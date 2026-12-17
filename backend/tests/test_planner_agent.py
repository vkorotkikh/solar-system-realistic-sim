"""Planner agent (epic issue C10): the loop, its tools, the number check, the endpoint and the provider call.

No live model runs here. A scripted stand-in returns what a model would: tool
calls, then a JSON answer. The tools run for real, so every trip and plan is
the planner's own output. The provider test sends nothing over the network:
it checks the request built for the Anthropic SDK and parses SDK response
objects.
"""

from __future__ import annotations

import asyncio
import json
import os
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from types import SimpleNamespace

import anthropic
import httpx2
import pytest
from anthropic.lib.credentials import WorkloadIdentityError
from anthropic.types.beta import BetaMessage
from fastapi.testclient import TestClient
from pydantic import ValidationError

import server
from planner.agent import loop as agent_loop
from planner.agent import provider_anthropic
from planner.agent import tools as agent_tools
from planner.agent.loop import (ANSWER_SCHEMA, MAX_MODEL_CALLS, MAX_TOOL_CALLS, STOP_TEXT, TOOL_LIMIT_NOTE,
                                AgentRequest, AssistantText, DailyLimit, ModelReply, ProviderError, ToolCall,
                                ToolResults, UserText, run_agent, unmatched_numbers)
from planner.agent.tools import ANSWER_RESERVE_S, TOOLS, Toolbox
from planner.trips import TripSearchRequest, search_trips
from planner.vehicle import VehicleCheckRequest, check_vehicle
from trajectory.budget import PlanningCancelled

TODAY = date(2026, 11, 12)
MARS = {"from": "earth", "to": "mars", "trip": "one_way", "objective": "min_delta_v", "flybys": 0,
        "earliest_departure": "2026-11-12", "latest_departure": "2027-01-31"}
STAGES = [{"name": "main", "dry_mass_kg": 6_500.0, "propellant_mass_kg": 18_000.0, "isp_s": 360.0}]
# The app's own backend: a direct loopback client, as the local profile requires for the agent.
client = TestClient(server.app, base_url="http://localhost", headers={"host": "localhost:8042"},
                    client=("127.0.0.1", 32123), raise_server_exceptions=False)


@pytest.fixture(autouse=True)
def _fresh_middleware_stack(monkeypatch) -> None:
    # Keep these requests out of the suite-wide trajectory rate-limit window.
    monkeypatch.setattr(server.app, "middleware_stack", None)


class Script:
    """A stand-in model: each step is a reply, or a function of the turns so far that returns one."""

    def __init__(self, *steps) -> None:
        self.steps = list(steps)
        self.calls: list[dict] = []

    def __call__(self, **call) -> ModelReply:
        self.calls.append(call)
        step = self.steps.pop(0)
        return step(call["turns"]) if callable(step) else step


def calls(*pairs: tuple[str, dict]) -> ModelReply:
    return ModelReply("tool_use", tool_calls=tuple(ToolCall(f"call-{index}", name, arguments)
                                                   for index, (name, arguments) in enumerate(pairs)),
                      usage={"input_tokens": 1_000, "output_tokens": 50}, model="test-model")


def tool(name: str, **arguments) -> ModelReply:
    return calls((name, arguments))


def answer(text: str, *, kind: str = "answer", trip: str = "", plan: bool = False, options=()) -> ModelReply:
    return ModelReply("end_turn", text=json.dumps({"kind": kind, "text": text, "show_trip_id": trip,
                                                   "show_plan": plan, "options": list(options)}),
                      usage={"input_tokens": 1_200, "output_tokens": 80}, model="test-model")


def results(turns) -> list[dict]:
    """The tool results the model was sent most recently."""
    last = next(turn for turn in reversed(turns) if isinstance(turn, ToolResults))
    return [json.loads(content) for _, content, _ in last.results]


def cheapest_answer(turns) -> ModelReply:
    """The answer a model keeping to the rules gives about the last search's cheapest trip."""
    trip = results(turns)[0]["trips"][0]
    leg = trip["legs"][0]
    return answer(f"Earth to Mars, one way, low Earth orbit to low Mars orbit, cheapest: leave "
                  f"{leg['depart']['date']}, arrive {leg['arrive']['date']}, {trip['total_days']:.0f} days, "
                  f"{trip['total_delta_v_km_s']:.2f} km/s in burns.", trip=trip["id"])


def prompt(text: str = "Earth to Mars", **extra) -> AgentRequest:
    return AgentRequest.model_validate({"messages": [{"role": "user", "text": text}], **extra})


def run(script, request: AgentRequest | None = None, **options) -> dict:
    return run_agent(request or prompt(), model="test-model", provider=script, today=TODAY, **options)


def toolbox() -> Toolbox:
    return Toolbox(deadline=time.monotonic() + 30.0, cancel=threading.Event(), today=TODAY)


# The loop.

def test_a_trip_prompt_runs_the_planner_and_shows_its_trip() -> None:
    script = Script(tool("find_place", query="Mars"), tool("search_trips", **MARS), cheapest_answer)
    reply = run(script)
    assert (reply["status"], reply["check"]) == ("ok", {"result": "passed", "problems": []})
    shown = reply["show"]
    assert (shown["kind"], shown["trip_id"], shown["request"]["to"]) == ("trip", "s1-t1", "mars")
    # The card's numbers are the planner's: the same search run directly gives the same trip.
    direct = search_trips(TripSearchRequest.model_validate(MARS), today=TODAY)["trips"][0]
    assert {**shown["trip"], "id": "t1"} == direct
    assert reply["reply"]["text"].startswith("Earth to Mars") and reply["actions"] == []
    usage = reply["usage"]
    assert (usage["model_calls"], usage["tool_calls"], usage["input_tokens"]) == (3, 2, 3_200)
    assert usage["models"] == ["test-model"]
    first = script.calls[0]
    assert first["model"] == "test-model" and first["tools"] == TOOLS and 0 < first["timeout_s"] <= 30
    assert "Today: 2026-11-12" in first["turns"][-1].text
    assert first["turns"][-1].text.endswith("The user's prompt:\nEarth to Mars")


def test_an_invented_number_gets_one_corrective_retry() -> None:
    invented = lambda turns: answer("Leave soon; it costs 77.77 km/s.", trip="s1-t1")  # noqa: E731
    script = Script(tool("search_trips", **MARS), invented, cheapest_answer)
    reply = run(script)
    assert reply["check"]["result"] == "corrected"
    [problem] = reply["check"]["problems"]
    assert "words: 77.77." in problem
    correction = script.calls[2]["turns"][-1]
    assert isinstance(correction, UserText) and "77.77" in correction.text
    assert reply["reply"]["text"].startswith("Earth to Mars")


def test_a_second_failure_is_replaced_by_a_sentence_built_from_the_trip() -> None:
    invented = answer("It costs 77.77 km/s.", trip="s1-t1")
    reply = run(Script(tool("search_trips", **MARS), invented, invented))
    assert reply["check"]["result"] == "replaced" and len(reply["check"]["problems"]) == 2
    trip, text = reply["show"]["trip"], reply["reply"]["text"]
    assert trip["legs"][0]["depart"]["date"] in text and f"{trip['total_delta_v_km_s']:.2f} km/s" in text
    assert "77.77" not in text
    assert unmatched_numbers(text, [trip]) == []  # the replacement passes the same check


def test_an_answer_that_is_not_json_is_retried_then_replaced() -> None:
    reply = run(Script(ModelReply("end_turn", text="Mars is far."), ModelReply("end_turn", text="{")))
    assert reply["check"] == {"result": "replaced", "problems": ["It is not valid JSON.", "It is not valid JSON."]}
    assert reply["show"] is None and "could not check" in reply["reply"]["text"]


def test_showing_a_trip_that_was_never_found_is_corrected() -> None:
    script = Script(tool("search_trips", **MARS), answer("Here it is.", trip="s9-t1"), cheapest_answer)
    reply = run(script)
    assert reply["check"]["result"] == "corrected" and "'s9-t1'" in reply["check"]["problems"][0]
    assert reply["show"]["trip_id"] == "s1-t1"


def test_an_unclear_place_becomes_a_question_with_the_matches_as_options() -> None:
    def ask(turns):
        return answer("Which Europa do you mean?", kind="Question",  # the API may change an enum value's case
                      options=[match["name"] for match in results(turns)[0]["matches"]])
    reply = run(Script(tool("find_place", query="Europa"), ask), prompt("Earth to Europa"))
    assert reply["check"]["result"] == "passed"  # the 52 in "Europa (52)" comes from the lookup
    assert reply["reply"] == {"kind": "question", "text": "Which Europa do you mean?",
                              "options": ["Europa (52)", "Europa"]}


def test_a_refusal_reaches_the_user_in_the_planners_words() -> None:
    script = Script(tool("search_trips", **{**MARS, "to": "vulcan"}), answer("I could not plan that trip."))
    reply = run(script)
    message = results(script.calls[1]["turns"])[0]["message"]
    assert message.startswith("No place is called 'vulcan'")
    assert reply["reply"]["text"] == f"I could not plan that trip. {message}"


def test_a_plan_is_solved_and_shown_with_its_trips_named_by_key() -> None:
    plan = {"trips": [{"key": "cargo", "search": MARS},
                      {"key": "crew", "search": {**MARS, "latest_departure": "2029-12-31"},
                       "after": {"trip": "cargo", "event": "arrives", "gap_days": 60}}]}
    reply = run(Script(tool("solve_plan", **plan), answer("The crew leaves after the cargo arrives.", plan=True)))
    shown = reply["show"]
    assert shown["kind"] == "plan" and shown["request"]["trips"][1]["after"]["gap_days"] == 60
    crew = shown["plan"]["trips"]["crew"]
    assert crew["status"] == "ok" and crew["chosen"]["id"] == "p1-crew-t1"


def test_earlier_turns_reach_the_model_but_only_the_users_numbers_count_as_sources() -> None:
    request = AgentRequest.model_validate({
        "messages": [{"role": "user", "text": "Earth to Mars with a 30 day stay"},
                     {"role": "assistant", "text": "Leave 2026-11-20."},
                     {"role": "user", "text": "When do we leave?"}],
        "app": {"date": "2027-01-01", "focused": "mars", "layers": {"moons": True, "asteroid_belt": False}},
    })
    script = Script(answer("You leave on 2026-11-20, for a 30 day stay."), answer("I will search that trip again."))
    reply = run(script, request)
    # 30 is the user's own number; the earlier answer's date must be searched again before it is quoted.
    [problem] = reply["check"]["problems"]
    assert "words: 2026-11-20." in problem
    turns = script.calls[0]["turns"]
    assert [type(turn) for turn in turns] == [UserText, AssistantText, UserText]
    assert "Date shown in the app: 2027-01-01" in turns[-1].text and "asteroid_belt off" in turns[-1].text


@pytest.mark.parametrize("stop", ["refusal", "max_tokens", "pause_turn"])
def test_a_stop_without_an_answer_returns_a_fixed_message_and_no_actions(stop) -> None:
    reply = run(Script(tool("set_layer", layer="moons", on=False), ModelReply(stop)))
    code = stop if stop in STOP_TEXT else "unexpected_stop"
    assert (reply["status"], reply["code"], reply["reply"]["text"]) == ("stopped", code, STOP_TEXT[code])
    assert (reply["actions"], reply["show"]) == ([], None)


def test_a_model_that_never_answers_stops_after_six_calls() -> None:
    script = Script(*[tool("find_place", query="Mars")] * MAX_MODEL_CALLS)
    reply = run(script)
    assert (reply["status"], reply["code"], reply["usage"]["model_calls"]) == ("stopped", "limit", MAX_MODEL_CALLS)


def test_tool_calls_past_the_cap_are_refused_not_run() -> None:
    script = Script(calls(*[("set_layer", {"layer": "orbits", "on": True})] * (MAX_TOOL_CALLS + 1)),
                    answer("The orbits are on."))
    reply = run(script)
    sent = script.calls[1]["turns"][-1].results
    assert [is_error for _, _, is_error in sent] == [False] * MAX_TOOL_CALLS + [True]
    assert json.loads(sent[-1][1]) == {"error": TOOL_LIMIT_NOTE}
    assert len(reply["actions"]) == reply["usage"]["tool_calls"] == MAX_TOOL_CALLS


def test_no_model_call_starts_without_time_left() -> None:
    script = Script()
    reply = run(script, seconds=1.0)
    assert (reply["status"], reply["code"], script.calls) == ("stopped", "limit", [])


def test_a_cancelled_prompt_stops_before_the_next_model_call() -> None:
    cancel = threading.Event()
    cancel.set()
    with pytest.raises(PlanningCancelled):
        run(Script(), cancel_event=cancel)


def test_cancellation_during_a_model_call_discards_its_answer_and_reaches_the_provider() -> None:
    cancel = threading.Event()

    def interrupted(_turns):
        cancel.set()
        return answer("Too late.")

    script = Script(interrupted)
    with pytest.raises(PlanningCancelled):
        run(script, cancel_event=cancel)
    assert script.calls[0]["cancel_event"] is cancel


@pytest.mark.parametrize("late_reply", [answer("Too late."), tool("find_place", query="Mars")])
def test_a_late_model_reply_counts_for_usage_without_running_tools_or_returning_actions(monkeypatch, late_reply) -> None:
    now = 0.0
    monkeypatch.setattr(agent_loop, "time", SimpleNamespace(monotonic=lambda: now))

    def delayed(_turns):
        nonlocal now
        now = 30.0
        return late_reply

    script = Script(tool("set_layer", layer="moons", on=False), delayed)
    reply = run(script, seconds=30.0)
    assert reply["status"] == "stopped" and reply["code"] == "limit"
    assert (reply["actions"], reply["show"], reply["check"]) == ([], None, None)
    assert (reply["usage"]["model_calls"], reply["usage"]["tool_calls"]) == (2, 1)
    assert reply["usage"]["output_tokens"] == 50 + late_reply.usage["output_tokens"]


def test_no_more_tools_start_after_one_uses_the_remaining_prompt_budget(monkeypatch) -> None:
    now = 0.0
    monkeypatch.setattr(agent_loop, "time", SimpleNamespace(monotonic=lambda: now))

    def slow_tool(*_args):
        nonlocal now
        now = 31.0
        return "{}", False

    monkeypatch.setattr(Toolbox, "run", slow_tool)
    reply = run(Script(calls(("find_place", {"query": "Mars"}), ("find_place", {"query": "Earth"}))), seconds=30.0)
    assert (reply["status"], reply["code"], reply["usage"]["tool_calls"]) == ("stopped", "limit", 1)


def test_an_answer_whose_checks_run_past_the_deadline_is_withheld(monkeypatch) -> None:
    now = 0.0
    monkeypatch.setattr(agent_loop, "time", SimpleNamespace(monotonic=lambda: now))
    judge = agent_loop._judge

    def slow_check(*args):
        nonlocal now
        now = 31.0
        return judge(*args)

    monkeypatch.setattr(agent_loop, "_judge", slow_check)
    reply = run(Script(answer("Hello.")), seconds=30.0)
    assert reply["status"] == "stopped" and reply["code"] == "limit"


def test_actions_come_back_in_the_order_queued() -> None:
    script = Script(calls(("focus_on", {"place_id": "mars", "follow": True}),
                          ("set_layer", {"layer": "asteroid_belt", "on": False})),
                    tool("set_date", date="2027-09-08"),
                    answer("Mars is in view on 2027-09-08, with the asteroid belt hidden."))
    reply = run(script)
    assert reply["check"]["result"] == "passed"  # the date is in the queued action's result
    assert reply["actions"] == [{"type": "focus_on", "place_id": "mars", "follow": True},
                                {"type": "set_layer", "layer": "asteroid_belt", "on": False},
                                {"type": "set_date", "date": "2027-09-08"}]



def test_showing_a_trip_and_the_plan_together_is_corrected() -> None:
    reply = run(Script(tool("search_trips", **MARS), answer("Here it is.", trip="s1-t1", plan=True), cheapest_answer))
    assert reply["check"] == {"result": "corrected", "problems": ["Show either one trip or the plan, not both."]}


def test_showing_a_plan_that_was_never_solved_is_corrected() -> None:
    reply = run(Script(answer("Here is the plan.", plan=True), answer("No plan has been solved yet.")))
    assert reply["check"]["problems"] == ["No plan was solved in this prompt, so there is no plan to show."]
    assert reply["show"] is None


def test_a_plan_answer_that_fails_twice_is_replaced_by_the_plans_own_dates() -> None:
    invented = answer("It all costs 77.77 km/s.", plan=True)
    reply = run(Script(tool("solve_plan", trips=[{"key": "cargo", "search": MARS}]), invented, invented))
    plan = reply["show"]["plan"]
    assert reply["check"]["result"] == "replaced"
    assert reply["reply"]["text"] == (f"The plan's first trip leaves {plan['first_departure']['date']} and its "
                                      f"last trip arrives {plan['last_arrival']['date']}.")


def test_an_answer_rejected_on_the_last_model_call_is_replaced_at_once() -> None:
    script = Script(*[tool("find_place", query="Mars")] * (MAX_MODEL_CALLS - 1), answer("It costs 77.77 km/s."))
    reply = run(script)
    assert (reply["check"]["result"], len(reply["check"]["problems"]), reply["usage"]["model_calls"]) == (
        "replaced", 1, MAX_MODEL_CALLS)


def test_a_tool_use_stop_with_no_tool_calls_is_an_unexpected_stop() -> None:
    reply = run(Script(ModelReply("tool_use")))
    assert (reply["status"], reply["code"]) == ("stopped", "unexpected_stop")


def test_the_current_plan_reaches_the_model_and_its_numbers_count_as_sources() -> None:
    request = prompt("When does the crew leave?", plan={"trips": [
        {"key": "cargo", "search": {"to": "mars"}},
        {"key": "crew", "search": {"to": "mars"}, "after": {"trip": "cargo", "event": "arrives", "gap_days": 45}}]})
    script = Script(answer("The crew leaves 45 days after the cargo arrives."))
    reply = run(script, request)
    assert reply["check"]["result"] == "passed"  # 45 is in the plan the browser sent
    assert '"gap_days":45.0' in script.calls[0]["turns"][-1].text


@pytest.mark.parametrize("extra", [
    {"app": {"layers": {"comets": True}}},  # not one of the eight switches
    {"app": {"focused": "x" * 65}},
    {"messages": [{"role": "user", "text": "Hi"}, {"role": "assistant", "text": "Hello."}] * 20
     + [{"role": "user", "text": "Earth to Mars"}]},  # 41 messages
])
def test_requests_outside_the_contract_are_rejected(extra) -> None:
    with pytest.raises(ValidationError):
        AgentRequest.model_validate({"messages": [{"role": "user", "text": "Earth to Mars"}], **extra})


# The tools.

@pytest.mark.parametrize(("name", "arguments", "action"), [
    ("focus_on", {"place_id": "moon-jupiter-europa", "follow": True},
     {"type": "focus_on", "place_id": "moon-jupiter-europa", "follow": True}),
    ("focus_on", {"place_id": "leo", "follow": False},  # a named orbit is shown as its body
     {"type": "focus_on", "place_id": "earth", "follow": False}),
    ("set_date", {"date": "2027-09-08"}, {"type": "set_date", "date": "2027-09-08"}),
    ("set_layer", {"layer": "Asteroid_Belt", "on": False}, {"type": "set_layer", "layer": "asteroid_belt", "on": False}),
])
def test_app_actions_are_checked_and_queued(name, arguments, action) -> None:
    box = toolbox()
    content, is_error = box.run(name, arguments)
    assert not is_error and box.actions == [action] and json.loads(content)["queued"] == action


@pytest.mark.parametrize(("name", "arguments", "message"), [
    ("focus_on", {"place_id": "vulcan", "follow": True}, "No place has the id 'vulcan'"),
    ("focus_on", {"place_id": "mars", "follow": "yes"}, "follow must be true or false"),
    ("set_date", {"date": "2050-01-02"}, "from 1990-01-01 to 2050-01-01"),
    ("set_date", {"date": "20270908"}, "YYYY-MM-DD"),
    ("set_date", {"date": "2027-02-30"}, "YYYY-MM-DD"),
    ("set_layer", {"layer": "sun", "on": True}, "layer must be one of"),
    ("search_trips", {**MARS, "flybys": 5}, "flybys"),
    ("check_vehicle", {"trip_id": "s1-t1", "payload_mass_kg": 1.0, "stages": STAGES}, "No trip has the id 's1-t1'"),
    ("launch", {}, "There is no tool called 'launch'"),
])
def test_bad_tool_arguments_are_errors_the_model_can_correct(name, arguments, message) -> None:
    box = toolbox()
    content, is_error = box.run(name, arguments)
    assert is_error and message in json.loads(content)["error"] and box.actions == []


def test_the_vehicle_check_uses_the_burns_of_a_found_trip() -> None:
    box = toolbox()
    box.run("search_trips", MARS)
    content, is_error = box.run("check_vehicle", {"trip_id": "s1-t1", "payload_mass_kg": 6_500.0, "stages": STAGES})
    burns = [burn["delta_v_km_s"] for burn in box.trips["s1-t1"]["trip"]["legs"][0]["burns"]]
    expected = check_vehicle(VehicleCheckRequest.model_validate(
        {"burns_km_s": burns, "payload_mass_kg": 6_500.0, "stages": STAGES}))
    assert not is_error and len(burns) == 2
    assert json.loads(content) == {"trip_id": "s1-t1", "burns_km_s": burns, **json.loads(json.dumps(expected))}


def test_an_agent_search_holds_a_shared_search_slot_while_it_runs(monkeypatch) -> None:
    slots, seen = threading.BoundedSemaphore(1), []

    def search(_request, **_options) -> dict:
        seen.append(slots.acquire(blocking=False))  # False: this search holds the only slot
        return {"status": "refused", "code": "no_route", "message": "No route."}
    monkeypatch.setattr(agent_tools, "search_trips", search)
    box = Toolbox(deadline=time.monotonic() + 30.0, cancel=threading.Event(), today=TODAY, search_slots=slots)
    box.run("search_trips", MARS)
    assert seen == [False] and slots.acquire(blocking=False)  # held during the search, free after it


def test_an_agent_search_gives_up_when_the_search_slots_stay_busy() -> None:
    slots = threading.BoundedSemaphore(1)
    assert slots.acquire(blocking=False)  # an HTTP search holds the only slot
    box = Toolbox(deadline=time.monotonic() + ANSWER_RESERVE_S + 1.5, cancel=threading.Event(), today=TODAY,
                  search_slots=slots)
    text, is_error = box.run("search_trips", MARS)
    assert is_error and "busy" in json.loads(text)["error"]


def test_a_search_with_no_time_left_is_refused() -> None:
    box = Toolbox(deadline=time.monotonic() + 5.0, cancel=threading.Event(), today=TODAY)  # inside the answer reserve
    content, is_error = box.run("search_trips", MARS)
    assert is_error and "No time is left" in json.loads(content)["error"] and box.trips == {}


# The number check.

@pytest.mark.parametrize(("text", "unmatched"), [
    ("Burns of 3.71 and 2.04 km/s, 5.76 in all.", []),
    ("About 5.8 km/s in about 300 days.", []),  # roundings
    ("5.7 km/s", ["5.7"]),  # a truncation is not a rounding
    ("299 days", ["299"]),
    ("Leave 2026-11-12.", []),
    ("Leave 2026-11-13.", ["2026-11-13"]),
    ("Two trips, 3 burns and 10 options.", []),  # counts of ten or less
    ("13 options", ["13"]),
    ("An orbit 42,164 km from the centre.", []),  # numbers inside the planner's text count
    ("Trips t1 and s2-t3.", []),  # ids are not numbers
    ("It takes 12 days.", ["12"]),  # the day of a source date is not a number to quote
    ("11 options", ["11"]),  # nor is its month
    ("The 2026 launch window.", []),  # its year is
    ("8 km/s", ["8"]),  # a small number with a unit is a quantity, not a count
    ("9 days", ["9"]),
    ("8 trips", []),  # without a unit it is a count
    ("About 2 km/s at arrival.", []),  # a quantity that a source of its kind rounds to (2.04)
    ("About 2 days late.", ["2"]),  # but a burn's speed is no duration
    ("A 300 km orbit.", ["300"]),  # nor is the flight time a distance
    ("A 9-month trip and a two-day stay.", ["9", "two"]),  # a hyphen joins a number to its unit
    ("A one-way trip.", []),  # a hyphen with no unit after it leaves a count
    ("A 9 month trip.", ["9"]),  # months, weeks, minutes, AU and g are units too
    ("5 minutes of burn, 3 g at most.", ["5", "3"]),
    ("Eight km/s in burns.", ["Eight"]),  # a number written as a word is checked like digits
    ("Six km/s in burns.", []),  # and passes as a rounding (5.76) like digits do
    ("Nine months in flight.", ["Nine"]),
    ("Two burns and two trips.", []),  # a word count with no unit stays a count
    ("Four km/s of burns.", []),  # a word that a source rounds to (3.71)
    ("It takes 7 days.", ["7"]),  # the search's own run time is not a number to quote
])
def test_the_number_check(text, unmatched) -> None:
    sources = [{"total_delta_v_km_s": 5.76, "burns_km_s": [3.71, 2.04], "date": "2026-11-12", "total_days": 300.0,
                "name": "Geostationary orbit, 42,164 km from Earth's centre",
                "searched": {"seconds": 6.9, "transfer_solves": 9_646}}]
    assert unmatched_numbers(text, sources) == unmatched


def test_torch_and_course_report_fields_back_answers_in_their_units() -> None:
    # The shapes a torch leg and a course report return (backend/planner/trips.py _torch_leg, course.py report).
    # Each figure below is backed by one field only, so dropping any suffix from the check fails this test.
    torch_leg = {"drive": {"kind": "torch", "acceleration_g": 0.3}, "thrust": [{"phase": "accelerate", "hours": 6.2}],
                 "closest_sun_approach_au": 0.9855, "ends_bound_percent": 0.73}
    rocket_leg = {"course": {"closest_sun_approach": {"au": 0.7533}, "belts": [{"belt": "asteroid", "days_inside": 3.6}]}}
    text = ("The torch ship holds 0.3 g, burns for 6 hours, passes 0.99 AU from the Sun and ends 0.73% bound. "
            "The rocket passes 0.75 AU from the Sun and spends 3.6 days in the asteroid belt.")
    assert unmatched_numbers(text, [torch_leg, rocket_leg]) == []
    assert unmatched_numbers("It holds 0.5 g and passes 1.2 AU from the Sun.", [torch_leg, rocket_leg]) == ["0.5", "1.2"]


def test_a_figure_must_match_a_result_in_the_same_unit_not_just_the_same_kind() -> None:
    leg = {"closest_sun_approach_au": 0.7533, "thrust": [{"hours": 6.2}], "peak_speed_km_s": 1238.1,
           "nearest_asteroid": {"distance_km": 129524}, "propellantUsedKg": 12400.0, "flight_days": 258.4,
           "stages": [{"isp_s": 360.0}]}
    wrong = ("It passes 0.75 km from the Sun, burns for 6 days, peaks at 1238.1 m/s, passes 129524 AU from an asteroid "
             "and burns 12400 t of propellant.")
    assert unmatched_numbers(wrong, [leg]) == ["0.75", "6", "1238.1", "129524", "12400"]
    right = "It passes 0.75 AU from the Sun, burns for 6 h, flies 258 d at up to 1238.1 km/s with an Isp of 360 seconds."
    assert unmatched_numbers(right, [leg]) == []


@pytest.mark.parametrize(("result", "text"), [
    ("12 min", "12 minutes"), ("12 minutes", "12 mins"), ("5 weeks", "5 week"), ("3 weeks", "3 wks"),
    ("9 months", "9 month"), ("2 yr", "2 years"), ("2 years", "2 yrs"), ("45 degrees", "45°"),
    ("12 tonnes", "12 t"), ("12 tons", "12 ton"), ("500 kg", "500 kilograms"), ("150 km", "150 kilometres"),
    ("150 km", "150 kilometers"), ("1.5 AU", "1.5 astronomical units"), ("283 hours", "283 hrs"),
    ("40 seconds", "40 secs"), ("6.26 km/s", "6.26 km/sec"), ("6.26 km/s", "6.26 kilometres per second"),
    ("6.26 km/s", "6.26 kilometers a second"), ("340 m/s", "340 m/sec"), ("90 km/h", "90 kph"),
    ("90 km/h", "90 kilometres an hour"), ("5%", "5 percent"), ("5%", "5 per cent")])
def test_every_spelling_of_a_unit_backs_the_others(result, text) -> None:
    assert unmatched_numbers(text, [{"note": result}]) == []


def test_a_short_ton_is_not_a_tonne() -> None:
    assert unmatched_numbers("A 5 tonne payload.", [], ["a payload of 5 tons"]) == ["5"]


def test_number_words_from_other_alphabets_are_not_read_as_numbers() -> None:
    # Case-insensitive matching folds the long s and the dotted capital I into ASCII letters, which crashed the lookup.
    words = ["Earth to Mars in ſix days with forty-ſix burns and NİNE stops"]
    assert unmatched_numbers("Six days and NİNE stops.", [], words) == ["Six"]


def test_a_unit_spelled_another_way_still_needs_a_result_in_that_unit() -> None:
    trip = {"total_days": 283.0, "distance_km": 200.0, "total_delta_v_km_s": 6.26}
    text = "It takes 283 hrs, ends 200 astronomical units out and needs 6.26 m/sec."
    assert unmatched_numbers(text, [trip]) == ["283", "200", "6.26"]


def test_a_fraction_backs_the_same_figure_as_a_percent() -> None:
    vehicle = {"reserveFraction": 0.05, "propellant_fraction": 0.3939}
    assert unmatched_numbers("It keeps a 5% reserve, a fraction of 0.05, and burns 39.4% of its mass.", [vehicle]) == []
    assert unmatched_numbers("It keeps a 6% reserve.", [vehicle]) == ["6"]


def test_the_users_number_words_back_the_answer() -> None:
    words = ["Earth to Mars with a stay of two weeks"]
    assert unmatched_numbers("A two-week stay, so 2 weeks on Mars.", [], words) == []
    assert unmatched_numbers("A three-week stay.", [], words) == ["three"]
    # A number word with no unit after it backs nothing: "one way" must not back "1 km/s".
    assert unmatched_numbers("It needs 1 km/s more and 1 day longer.", [], ["Earth to Mars, one way"]) == ["1"]


def test_a_real_torch_search_with_a_course_report_backs_its_own_figures() -> None:
    # Real producer output: a field renamed in trips.py or course.py fails here, not in a user's answer.
    answer = search_trips(TripSearchRequest.model_validate({
        "to": "jupiter", "earliest_departure": "2026-11-12", "latest_departure": "2026-11-12",
        "drive": {"kind": "torch", "acceleration_g": 1.0}, "include": ["course"]}), today=date(2026, 11, 12))
    leg = answer["trips"][0]["legs"][0]
    belt, burn = leg["course"]["belts"][0], leg["thrust"][0]
    text = (f"It holds {leg['drive']['acceleration_g']} g, burns for {burn['hours']} hours, passes "
            f"{leg['closest_sun_approach_au']} AU from the Sun, ends {leg['ends_bound_percent']}% bound and spends "
            f"{belt['days_inside']:.2f} days in the asteroid belt, {leg['flight_days']} days in all.")
    assert unmatched_numbers(text, [answer]) == []


def test_the_users_own_numbers_back_any_unit_and_the_planners_back_only_their_own() -> None:
    words = ["Earth to Mars with a payload of 6500 and a 30 day stay"]
    vehicle = {"propellantUsedKg": 12_400.0, "requestedDeltaV_km_s": 3.71, "stages": [{"isp_s": 360.0}]}
    assert unmatched_numbers("6,500 kg aboard, a 30 day stay, then 30 km/s.", [], words) == ["30"]
    assert unmatched_numbers("It burns 12,400 kg at 3.71 km/s, with an Isp of 360 s.", [vehicle]) == []
    assert unmatched_numbers("It burns 360 kg.", [vehicle]) == ["360"]  # 360 is the engine's Isp, not a mass


# The request.

@pytest.mark.parametrize("messages", [
    [{"role": "assistant", "text": "Hello."}, {"role": "user", "text": "Mars"}],
    [{"role": "user", "text": "Mars"}, {"role": "assistant", "text": "Which Mars?"}],
    [{"role": "user", "text": "x" * 2_001}],
])
def test_a_conversation_runs_from_user_to_user_with_short_prompts(messages) -> None:
    with pytest.raises(ValidationError):
        AgentRequest.model_validate({"messages": messages})


def test_the_daily_limit_restarts_each_utc_day() -> None:
    limit = DailyLimit(1)
    assert [limit.take(date(2026, 11, 12)), limit.take(date(2026, 11, 12)), limit.take(date(2026, 11, 13))] \
        == [True, False, True]


# The endpoint.

BODY = {"messages": [{"role": "user", "text": "Earth to Mars"}]}


@pytest.fixture
def agent_on(monkeypatch):
    def turn_on(provider, limit: int = 200) -> None:
        monkeypatch.setattr(server, "PLANNER_AGENT_MODEL", "test-model")
        monkeypatch.setattr(server, "PLANNER_AGENT_PROVIDER", provider)
        monkeypatch.setattr(server, "PLANNER_AGENT_DAILY_LIMIT", DailyLimit(limit))
    return turn_on


def test_with_no_model_set_the_agent_is_off(monkeypatch) -> None:
    monkeypatch.setattr(server, "PLANNER_AGENT_MODEL", None)
    agent = client.get("/planner/capabilities").json()["agent"]
    assert (agent["enabled"], agent["model"]) == (False, None)
    response = client.post("/planner/agent", json=BODY)
    assert response.status_code == 503 and response.json()["detail"]["code"] == "planner_agent_disabled"


@pytest.mark.parametrize(("peer", "headers"), [
    ("198.51.100.8", {}),  # not this machine
    ("127.0.0.1", {"host": "rebound.example:8042"}),  # a page whose name was rebound to this machine
    ("127.0.0.1", {"origin": "https://untrusted.example"}),
    ("127.0.0.1", {"x-forwarded-for": "198.51.100.8"}),
])
def test_the_agent_answers_only_this_machine_and_the_apps_own_pages(agent_on, peer, headers) -> None:
    script = Script(answer("Hello."))
    agent_on(script)
    outsider = TestClient(server.app, base_url="http://localhost", headers={"host": "localhost:8042"},
                          client=(peer, 32123), raise_server_exceptions=False)
    response = outsider.post("/planner/agent", json=BODY, headers=headers)
    assert response.status_code == 403 and response.json()["detail"]["code"] == "planner_agent_local_only"
    assert script.calls == []
    assert client.post("/planner/agent", json=BODY, headers={"origin": "http://localhost:5173"}).status_code == 200


def test_the_endpoint_answers_a_prompt(agent_on) -> None:
    agent_on(Script(tool("search_trips", **MARS), cheapest_answer))
    assert client.get("/planner/capabilities").json()["agent"] == {
        "enabled": True, "model": "test-model", "max_prompt_chars": 2_000, "max_prompts_per_day": 200,
        "max_request_bytes": 32_768}
    response = client.post("/planner/agent", json=BODY)
    assert response.status_code == 200
    body = response.json()
    assert (body["status"], body["show"]["trip_id"], body["check"]["result"]) == ("ok", "s1-t1", "passed")


def test_the_daily_limit_refuses_prompts_past_it_and_frees_the_slot(agent_on) -> None:
    agent_on(Script(answer("Hello.")), limit=1)
    assert client.post("/planner/agent", json=BODY).status_code == 200
    for _ in range(3):  # more refusals than the two agent slots: a refusal that kept its slot would turn into 503
        response = client.post("/planner/agent", json=BODY)
        assert response.status_code == 429 and response.json()["detail"]["code"] == "planner_agent_daily_limit"
    agent_on(Script(answer("Hello again.")), limit=1)
    assert client.post("/planner/agent", json=BODY).status_code == 200


@pytest.mark.parametrize(("retryable", "status"), [(True, 503), (False, 502)])
def test_provider_failures_become_gateway_errors(agent_on, retryable, status) -> None:
    def failing(**_call):
        raise ProviderError("model_error", "The model provider returned HTTP 500.", retryable=retryable)
    agent_on(failing)
    response = client.post("/planner/agent", json=BODY)
    assert response.status_code == status
    assert response.json()["detail"] == {"code": "model_error", "message": "The model provider returned HTTP 500.",
                                         "retryable": retryable, "context": {}}


def test_a_prompt_that_got_no_model_reply_gives_its_daily_slot_back(agent_on, monkeypatch) -> None:
    def down(**_call) -> ModelReply:
        raise ProviderError("model_unreachable", "The model provider could not be reached in time.", retryable=True)
    agent_on(down, limit=1)
    assert client.post("/planner/agent", json=BODY).status_code == 503
    monkeypatch.setattr(server, "PLANNER_AGENT_PROVIDER", Script(answer("Hello.")))
    assert client.post("/planner/agent", json=BODY).status_code == 200  # the failed prompt cost nothing


def test_a_failed_prompt_cannot_refund_a_new_days_prompt(agent_on, monkeypatch) -> None:
    now = datetime(2026, 12, 4, 23, 59, 59, tzinfo=timezone.utc)
    clock = SimpleNamespace(now=lambda tz: now.astimezone(tz))
    monkeypatch.setattr(agent_loop, "dt", SimpleNamespace(datetime=clock, timezone=timezone))
    monkeypatch.setattr(server, "datetime", clock)

    def fail_after_midnight(_turns):
        nonlocal now
        now = datetime(2026, 12, 5, tzinfo=timezone.utc)
        # A second prompt takes the new day's only slot before the first prompt fails.
        assert server.PLANNER_AGENT_DAILY_LIMIT.take()
        raise ProviderError("model_unreachable", "No reply.", retryable=True)

    agent_on(Script(fail_after_midnight, answer("Extra prompt.")), limit=1)
    assert client.post("/planner/agent", json=BODY).status_code == 503
    response = client.post("/planner/agent", json=BODY)
    assert response.status_code == 429 and response.json()["detail"]["code"] == "planner_agent_daily_limit"


def test_a_prompt_that_failed_after_a_model_reply_keeps_its_slot(agent_on) -> None:
    def down(_turns) -> ModelReply:
        raise ProviderError("model_unreachable", "The model provider could not be reached in time.", retryable=True)
    agent_on(Script(tool("find_place", query="mars"), down), limit=1)
    assert client.post("/planner/agent", json=BODY).status_code == 503
    assert client.post("/planner/agent", json=BODY).status_code == 429  # the first reply was paid for


def test_the_endpoint_gives_the_agent_the_http_search_slots(agent_on, monkeypatch) -> None:
    seen: dict = {}

    def fake_run_agent(_request, **options) -> dict:
        seen.update(options)
        return {"status": "ok"}
    agent_on(Script())
    monkeypatch.setattr(server, "run_agent", fake_run_agent)
    assert client.post("/planner/agent", json=BODY).status_code == 200
    assert seen["search_slots"] is server._planner_search_guard


def test_a_busy_agent_answers_503_without_using_a_prompt(agent_on, monkeypatch) -> None:
    agent_on(Script(answer("Hello.")), limit=1)
    guard = threading.BoundedSemaphore(1)
    monkeypatch.setattr(server, "_planner_agent_guard", guard)
    assert guard.acquire(blocking=False)
    response = client.post("/planner/agent", json=BODY)
    assert (response.status_code, response.json()["detail"]["code"], response.headers["Retry-After"]) == (
        503, "planner_agent_busy", "2")
    guard.release()
    assert client.post("/planner/agent", json=BODY).status_code == 200  # the day's one prompt is still there


def test_a_timed_out_prompt_answers_504_and_frees_its_slot(agent_on, monkeypatch) -> None:
    def slow(**_call) -> ModelReply:
        time.sleep(0.3)  # gstack-timing-ok: six times the endpoint timeout; the assertions are on the outcome
        return answer("Too late.")
    agent_on(slow)
    guard = threading.BoundedSemaphore(1)
    monkeypatch.setattr(server, "_planner_agent_guard", guard)
    monkeypatch.setattr(server, "PLANNER_AGENT_TIMEOUT_SECONDS", 0.05)
    response = client.post("/planner/agent", json=BODY)
    assert (response.status_code, response.json()["detail"]["code"]) == (504, "planner_agent_timeout")
    assert guard.acquire(timeout=2.0)
    guard.release()


def test_an_overlong_prompt_is_rejected_before_any_model_call(agent_on) -> None:
    script = Script()
    agent_on(script)
    response = client.post("/planner/agent", json={"messages": [{"role": "user", "text": "x" * 2_001}]})
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "trajectory_request_validation_error" and script.calls == []


# The Anthropic provider.

def _schemas(schema: dict):
    yield schema
    yield from (node for child in [*schema.get("properties", {}).values(), *filter(None, [schema.get("items")])]
                for node in _schemas(child))


def test_the_strict_schemas_stay_inside_the_apis_limits() -> None:
    # Strict tools and JSON outputs (structured-outputs docs, 2026-11): every object closed, no numeric or
    # length limits, at most 20 strict tools, 24 optional parameters and 16 union-typed parameters in all.
    nodes = [node for root in [*(tool.input_schema for tool in TOOLS), ANSWER_SCHEMA] for node in _schemas(root)]
    objects = [node for node in nodes if node.get("type") == "object"]
    assert all(node["additionalProperties"] is False and set(node["required"]) <= set(node["properties"])
               for node in objects)
    assert not [key for node in nodes for key in ("minimum", "maximum", "minLength", "maxLength", "multipleOf",
                                                 "anyOf", "oneOf") if key in node]
    assert not [node for node in nodes if isinstance(node.get("type"), list)]
    assert len(TOOLS) <= 20 and sum(len(node["properties"]) - len(node["required"]) for node in objects) <= 24


class SlowBody(httpx2.AsyncByteStream):
    """A progressing response. Every chunk arrives well within the SDK read timeout."""

    def __init__(self) -> None:
        self.started = threading.Event()
        self.closed = threading.Event()
        self.chunks = 0

    async def __aiter__(self):
        self.started.set()
        for _ in range(200):
            await asyncio.sleep(0.01)
            self.chunks += 1
            yield b" "
        raise AssertionError("provider kept reading after the deadline or disconnect")

    async def aclose(self):
        self.closed.set()

    def client(self):
        transport = httpx2.MockTransport(lambda request: httpx2.Response(
            200, headers={"Content-Type": "application/json"}, stream=self))
        return anthropic.AsyncAnthropic(api_key="offline", max_retries=0,
                                        http_client=httpx2.AsyncClient(transport=transport))


def test_provider_stops_a_progressing_response_at_the_total_deadline() -> None:
    body = SlowBody()
    sdk = body.client()
    with pytest.raises(ProviderError) as raised:
        provider_anthropic.call_model(model="m", system="s", tools=(), answer_schema={}, turns=(UserText("hi"),),
                                      timeout_s=0.25, client=sdk)
    assert (raised.value.code, raised.value.retryable) == ("model_unreachable", True)
    assert 1 < body.chunks < 200
    assert body.closed.is_set() and sdk.is_closed()


def test_disconnected_prompt_closes_the_model_stream_and_frees_the_worker() -> None:
    body = SlowBody()
    sdk = body.client()
    owner = server._PromptOwner()
    guard = threading.BoundedSemaphore(1)

    async def disconnected():
        return body.started.is_set()

    async def scenario(executor):
        assert guard.acquire(blocking=False)
        with pytest.raises(server._RequestOwnerDisconnected):
            await server._run_request_owned_thread(
                SimpleNamespace(is_disconnected=disconnected), provider_anthropic.call_model,
                guard=guard, executor=executor, timeout_seconds=5, owner_context=owner,
                model="m", system="s", tools=(), answer_schema={}, turns=(UserText("hi"),),
                timeout_s=4, cancel_event=owner.cancel_event, client=sdk,
            )
        assert owner.cancel_event.is_set()
        assert await asyncio.to_thread(guard.acquire, timeout=1)
        assert body.closed.is_set() and sdk.is_closed()

    with ThreadPoolExecutor(max_workers=1) as executor:
        asyncio.run(scenario(executor))


class FakeClient:
    """Records the request and returns a canned SDK message, or raises an SDK error."""

    def __init__(self, outcome) -> None:
        self.outcome, self.request, self.options = outcome, None, None
        self.beta = SimpleNamespace(messages=SimpleNamespace(create=self._create))

    def with_options(self, **options):
        self.options = options
        return self

    async def __aenter__(self):
        return self

    async def __aexit__(self, *exc):
        pass

    async def _create(self, **request):
        self.request = request
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self.outcome


def test_a_completed_sdk_reply_at_the_deadline_still_costs_one_prompt(agent_on, monkeypatch) -> None:
    # Advance only the planner clocks. The HTTP owner and asyncio keep their real clocks.
    now = 0.0
    clock = SimpleNamespace(monotonic=lambda: now)
    monkeypatch.setattr(agent_loop, "time", clock)
    monkeypatch.setattr(provider_anthropic, "time", clock)

    class LateClient(FakeClient):
        async def _create(self, **request):
            nonlocal now
            reply = await super()._create(**request)
            now += self.options["timeout"] + 0.001  # parsing finishes just after the deadline
            return reply

    message = BetaMessage.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "test-model", "stop_reason": "end_turn",
        "stop_sequence": None, "usage": {"input_tokens": 120, "output_tokens": 30},
        "content": [{"type": "text", "text": answer("Too late.").text}]})
    monkeypatch.setattr(provider_anthropic.anthropic, "AsyncAnthropic", lambda **kwargs: LateClient(message))
    agent_on(provider_anthropic.call_model, limit=1)
    response = client.post("/planner/agent", json=BODY)
    assert response.status_code == 200, response.text
    result = response.json()
    assert (result["status"], result["code"], result["actions"]) == ("stopped", "limit", [])
    assert (result["usage"]["model_calls"], result["usage"]["output_tokens"]) == (1, 30)
    assert client.post("/planner/agent", json=BODY).status_code == 429


def test_the_provider_sends_strict_tools_and_the_answer_schema_and_parses_tool_calls() -> None:
    earlier = ModelReply("tool_use", replay=[{"type": "thinking", "thinking": "", "signature": "sig-1"},
                                             {"type": "tool_use", "id": "toolu_1", "name": "find_place",
                                              "input": {"query": "mars"}}])
    turns = (UserText("Earth to Mars"), AssistantText("Which Mars?"), UserText("The planet"), earlier,
             ToolResults((("toolu_1", '{"matches":[]}', False),)))
    response = BetaMessage.model_validate({
        "id": "msg_1", "type": "message", "role": "assistant", "model": "claude-test", "stop_reason": "tool_use",
        "stop_sequence": None, "usage": {"input_tokens": 120, "output_tokens": 30, "cache_read_input_tokens": 100},
        "content": [{"type": "thinking", "thinking": "", "signature": "sig-2"}, {"type": "text", "text": "Searching."},
                    {"type": "tool_use", "id": "toolu_2", "name": "search_trips", "input": {"to": "mars"}}]})
    fake = FakeClient(response)
    reply = provider_anthropic.call_model(model="claude-test", system="SYSTEM", tools=TOOLS, answer_schema={"x": 1},
                                          turns=turns, timeout_s=12.5, client=fake)
    request = fake.request
    assert fake.options == {"timeout": 12.5}
    assert (request["model"], request["system"], request["fallbacks"]) == ("claude-test", "SYSTEM", "default")
    assert request["betas"] == ["server-side-fallback-2026-07-01"]
    assert request["output_config"] == {"effort": "low", "format": {"type": "json_schema", "schema": {"x": 1}}}
    assert request["cache_control"] == {"type": "ephemeral"} and "tool_choice" not in request
    assert request["max_tokens"] == 16_000  # thinking is always on; a smaller cap truncates the answer
    assert [(sent["name"], sent["strict"], sent["input_schema"]) for sent in request["tools"]] \
        == [(spec.name, True, spec.input_schema) for spec in TOOLS]
    assert request["messages"] == [
        {"role": "user", "content": "Earth to Mars"},
        {"role": "assistant", "content": "Which Mars?"},
        {"role": "user", "content": "The planet"},
        {"role": "assistant", "content": earlier.replay},  # thinking blocks go back unchanged
        {"role": "user", "content": [{"type": "tool_result", "tool_use_id": "toolu_1", "content": '{"matches":[]}',
                                      "is_error": False}]},
    ]
    assert (reply.stop, reply.text, reply.model) == ("tool_use", "Searching.", "claude-test")
    assert reply.tool_calls == (ToolCall("toolu_2", "search_trips", {"to": "mars"}),)
    assert reply.usage == {"input_tokens": 120, "output_tokens": 30, "cache_read_input_tokens": 100,
                           "cache_creation_input_tokens": 0}
    assert reply.replay == [block.to_dict() for block in response.content]


_REQUEST = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")


def _status(error_class, status: int):
    return error_class("failed", response=httpx2.Response(status, request=_REQUEST), body=None)


@pytest.mark.parametrize(("error", "code", "retryable"), [
    (anthropic.APITimeoutError(request=_REQUEST), "model_unreachable", True),
    (_status(anthropic.RateLimitError, 429), "model_rate_limited", True),
    (_status(anthropic.AuthenticationError, 401), "model_credentials", False),
    (anthropic.CredentialsError("profile 'default' has expired"), "model_credentials", False),  # `ant auth login`
    (WorkloadIdentityError("token refresh failed"), "model_credentials", False),
    (_status(anthropic.InternalServerError, 529), "model_error", True),
    (_status(anthropic.BadRequestError, 400), "model_error", False),
])
def test_provider_errors_become_provider_neutral_errors(error, code, retryable) -> None:
    with pytest.raises(ProviderError) as raised:
        provider_anthropic.call_model(model="m", system="s", tools=TOOLS, answer_schema={}, turns=(UserText("hi"),),
                                      timeout_s=5.0, client=FakeClient(error))
    assert (raised.value.code, raised.value.retryable) == (code, retryable)


def test_missing_credentials_are_a_credentials_error_before_any_request(monkeypatch, tmp_path) -> None:
    for name in [name for name in os.environ if name.startswith("ANTHROPIC_")]:
        monkeypatch.delenv(name)
    monkeypatch.setenv("HOME", str(tmp_path))  # no `ant auth login` profile either
    monkeypatch.setenv("XDG_CONFIG_HOME", str(tmp_path))
    sent: list = []
    sdk = anthropic.AsyncAnthropic(max_retries=0, http_client=httpx2.AsyncClient(
        transport=httpx2.MockTransport(lambda request: sent.append(request) or httpx2.Response(500))))
    with pytest.raises(ProviderError) as raised:
        provider_anthropic.call_model(model="m", system="s", tools=TOOLS, answer_schema={}, turns=(UserText("hi"),),
                                      timeout_s=5.0, client=sdk)
    assert (raised.value.code, raised.value.retryable, sent) == ("model_credentials", False, [])


@pytest.mark.parametrize("error", [
    anthropic.CredentialsError("profile 'default' has expired"),
    _status(anthropic.AuthenticationError, 401),
])
def test_a_credentials_failure_allows_a_new_sign_in_on_the_next_call(monkeypatch, error) -> None:
    built: list = []

    def build(**options):
        built.append(options)
        return FakeClient(error)

    monkeypatch.setattr(provider_anthropic.anthropic, "AsyncAnthropic", build)
    for _ in range(2):
        with pytest.raises(ProviderError) as raised:
            provider_anthropic.call_model(model="m", system="s", tools=TOOLS, answer_schema={},
                                          turns=(UserText("hi"),), timeout_s=5.0)
        assert raised.value.code == "model_credentials"
    assert len(built) == 2  # the second prompt built a fresh client, which reads a new `ant auth login`
