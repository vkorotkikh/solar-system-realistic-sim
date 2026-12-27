"""Vehicle check: can a staged vehicle fly a list of burns (spec section 7.5).

A stateless wrapper over the existing staged rocket-equation budget, without
the mining mission's cargo inputs.
"""

from __future__ import annotations

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, PrivateAttr, StrictStr, model_validator

from flight.catalog import UnknownVehicle, full_stage
from mission.vehicle_service import StageDefinition, VehicleDefinition, VehicleService

MAX_STAGES = 12  # the mission planner's existing stage limit
MAX_BURNS = 32


class Stage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: StrictStr = Field(min_length=1, max_length=64)
    dry_mass_kg: float = Field(gt=0.0, le=1e9)
    propellant_mass_kg: float = Field(gt=0.0, le=1e9)
    isp_s: float = Field(gt=0.0, le=10_000.0)


class VehicleCheckRequest(BaseModel):
    """One vehicle check. The same model checks HTTP bodies and agent tool calls.

    The vehicle is typed in as `stages`, or named by `vehicle_id`: a ship of the flight catalog,
    checked with full tanks as the one stage the flight layer exports for it.
    """

    model_config = ConfigDict(extra="forbid")

    burns_km_s: list[Annotated[float, Field(ge=0.0, le=100.0)]] = Field(min_length=1, max_length=MAX_BURNS)
    payload_mass_kg: float = Field(gt=0.0, le=1e9)
    reserve_fraction: float = Field(0.05, ge=0.0, le=0.4)
    stages: list[Stage] | None = Field(None, min_length=1, max_length=MAX_STAGES)
    vehicle_id: StrictStr | None = Field(None, min_length=1, max_length=64)
    _catalog_stage: StageDefinition | None = PrivateAttr(default=None)

    @model_validator(mode="after")
    def _one_vehicle(self) -> "VehicleCheckRequest":
        if (self.stages is None) == (self.vehicle_id is None):
            raise ValueError("give exactly one of `stages` and `vehicle_id`")
        if self.vehicle_id is not None:
            try:
                # The 10,000 s input bound applies to custom chemical stages.
                # Catalog entries already passed the flight vehicle checks.
                self._catalog_stage = full_stage(self.vehicle_id)
            except UnknownVehicle as exc:
                raise ValueError(str(exc)) from None
        return self


def check_vehicle(request: VehicleCheckRequest) -> dict:
    """Burn the stages in order; report each burn's fuel, any shortfall and the margin left."""
    vehicle = VehicleDefinition(
        name="vehicle",
        stages=[request._catalog_stage] if request._catalog_stage is not None else [
            StageDefinition(**stage.model_dump()) for stage in request.stages or []
        ],
    )
    return VehicleService().evaluate_burn_budget(
        vehicle,
        payload_mass_kg=request.payload_mass_kg,
        burns_km_s=request.burns_km_s,
        reserve_fraction=request.reserve_fraction,
    )
