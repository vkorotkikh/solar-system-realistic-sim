"""Small, asymmetric mission fixture. No vehicle build or network access needed."""

import json
import shutil
import subprocess
from types import SimpleNamespace

import pytest

from shipyard import solids, viewer
from shipyard.parts import Part


def fixture_model():
    parts = [
        Part(
            "box",
            "Cabin",
            "vehicle",
            "metal",
            solids.box(0, 2, 0, 1, 0, 4),
            "assumed",
            [],
            mass_kg=400,
        ),
        Part(
            "brace",
            "Dock support",
            "vehicle",
            "metal",
            solids.box(1, 2, -1, 1, -1, 1),
            "assumed",
            [],
            mass_kg=50,
        ),
    ]
    dock = {
        "key": "dock",
        "label": "Berth",
        "note": "Dock cut",
        "eye": (-9, 0, 6),
        "target": (-0.5, 0, 6),
        "cut": ("lengthwise", -0.5),
        "missions": ["both"],
        "labels": [{"side": "right", "at": (0, 0, 6), "text": "Top port"}],
    }
    site = {
        "key": "site",
        "label": "Landed",
        "note": "Upright",
        "eye": (10, 3, 6),
        "target": (1, 0.5, 2),
        "up": (0, 0, 1),
        "cut": None,
        "missions": ["landed", "moving"],
    }
    route = dict(site, key="route", label="Unload freight", steps=["landed", "moving"])
    missions = [
        {
            "key": "both",
            "label": "Both",
            "note": "Attached",
            "status": "Unverified",
            "view": "dock",
            "poses": {"box": [(0, 1, 8, 90, True)], "brace": [(0, 0, 2, 0, False)]},
        },
        {
            "key": "landed",
            "label": "Landed",
            "note": "Deployed",
            "view": "site",
            "poses": {"box": [(0, 0, 0, 0, False)]},
        },
        {
            "key": "moving",
            "label": "Moving",
            "note": "In transit",
            "view": "route",
            "poses": {"box": [(1, 0, 0, 0, False)]},
        },
    ]
    return SimpleNamespace(
        NAME="Mission test",
        SUBTITLE="Rotation and separation",
        R_HULL=1,
        GROUPS=[("vehicle", "Vehicle")],
        FIG={},
        MATERIALS={"metal": (10, "#d0a04c", "")},
        ship=lambda: (parts, {"length": 8}),
        summary=lambda: {
            "rows": [],
            "findings": [],
            "total_solids_kg": 450,
            "total_budget_kg": 500,
            "length_m": 8,
            "fleet_length_m": 8,
            "com_m": 4,
            "fleet_com_m": 4,
        },
        views=lambda: [dock, site, route],
        viewer_parts=lambda: parts,
        viewer_data=lambda: {"missions": missions, "defaultMission": "both"},
    )


def test_mission_data_and_html_slots(tmp_path):
    model = fixture_model()
    model.NAME = "</title><script>window.pwned=true</script><!--<ScRiPt>"
    data = viewer.ship_data(model)
    assert data["missions"][0]["poses"]["box"] == [(0, 1, 8, 90, True)]
    assert "brace" not in data["missions"][1]["poses"]
    out = tmp_path / "ship.html"
    viewer.build(data, out)
    html = out.read_text(encoding="utf-8")
    assert model.NAME not in html
    assert "three@0.182.0" in html
    assert json.loads(html.split("window.DATA = ", 1)[1].split(";</script>", 1)[0])["name"] == model.NAME
    model.detail_script = lambda: "const detailLayer = {update() {}};"
    assert model.detail_script() in viewer.page(model)
    with pytest.raises(ValueError, match="script end"):
        viewer.build(data, out, detail_script="</ScRiPt >")


def test_reject_stale_mission_references_and_invalid_transforms():
    model = fixture_model()
    model.viewer_data()["missions"][1]["poses"]["removed"] = [(0, 0, 0, 0, False)]
    with pytest.raises(ValueError, match="unknown part removed"):
        viewer.ship_data(model)
    model = fixture_model()
    model.viewer_data()["missions"][0]["poses"]["box"] = [(0, 0, 0, 90, 2)]
    with pytest.raises(ValueError, match="invalid pose"):
        viewer.ship_data(model)
    model = fixture_model()
    model.views()[2]["steps"].append("both")
    with pytest.raises(ValueError, match="incompatible sequence"):
        viewer.ship_data(model)
    model = fixture_model()
    model.viewer_data()["missions"][0]["view"] = "site"
    with pytest.raises(ValueError, match="invalid camera"):
        viewer.ship_data(model)


@pytest.mark.skipif(
    not (viewer.ROOT / "node_modules/esbuild/bin/esbuild").exists(),
    reason="requires npm ci",
)
def test_offline_export_and_browser(tmp_path):
    out = tmp_path / "ship.html"
    data = viewer.ship_data(fixture_model())
    data.update(defaultMission="landed", comparisonMission="both")
    data["detailScript"] = "window.pwned = true"  # an inert field, never part of the bundle
    viewer.build(
        data,
        out,
        offline=True,
        detail_script="const detailLayer={update(s){window.seen=s.mission}};",
    )
    html = out.read_text(encoding="utf-8")
    assert "cdn.jsdelivr.net" not in html and 'type="importmap"' not in html
    assert (viewer.ROOT / "node_modules/three/LICENSE").read_text(encoding="utf-8") in html
    if not shutil.which("node") or not (viewer.ROOT / "node_modules/playwright").is_dir():
        pytest.skip("Playwright unavailable")
    run = subprocess.run(
        ["node", "-e", BROWSER, str(out)],
        cwd=viewer.ROOT,
        check=False,
        capture_output=True,
        text=True,
        timeout=60,
    )
    if run.returncode == 77:
        pytest.skip("Playwright Chromium unavailable")
    assert run.returncode == 0, run.stdout + run.stderr


BROWSER = r"""
const assert = require('node:assert/strict');
const {chromium} = require('playwright');
if (!require('node:fs').existsSync(chromium.executablePath())) process.exit(77);
(async () => {
  const browser = await chromium.launch({
    executablePath: chromium.executablePath(),
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    const page = await browser.newPage({viewport: {width:1280, height:720}, offline:true});
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    page.on('request', req => { if (req.url().startsWith('http')) errors.push(req.url()); });
    await page.goto(require('node:url').pathToFileURL(process.argv[1]).href + '#dock');
    await page.waitForFunction(() => window.shipViewer?.stats.frames, null, {timeout:10000});
    const initial = await page.evaluate(() => {
      const {parts, stats} = shipViewer, c = parts[0].copies[0];
      const rounded = v => v.toArray().map(x => +x.toFixed(4) || 0);
      return [window.pwned || false, window.seen, stats.frames, stats.outlines,
              rounded(c.bounds.min),rounded(c.bounds.max),rounded(c.cap.position),rounded(c.cap.scale)];
    });
    assert.deepEqual(initial, [false,'both',1,1,[4,-1,0],[8,1,1],[6,0,0.5],[4.001,2.001,1]]);
    assert.equal(await page.locator('#leaders text').textContent(), 'Top port');
    // Signed clipping normal and offsets must follow the rotated AND inverted local box.
    assert.deepEqual(await page.evaluate(() => {
      const g = shipViewer.scene.getObjectByProperty('isLineSegments',true).geometry;
      const a = g.attributes.position.array.slice(0,g.drawRange.count*3);
      return [0,1,2].map(j => {
        const v=a.filter((_,i) => i%3===j);
        return [+Math.min(...v).toFixed(4), +Math.max(...v).toFixed(4)];
      });
    }), [[-0.5002,-0.5002],[-1,1],[4,8]]);
    await page.keyboard.press('l');
    await page.waitForFunction(() => !document.querySelector('#leaders text'));
    const rect = await page.locator('#c').boundingBox();
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    assert.deepEqual(await page.evaluate(() => [shipViewer.state.picked, shipViewer.stats.outlines]), [0,1]);
    await page.evaluate(() => {
      const input = document.getElementById('cut-at');
      for (let i=301;i<=400;i++) { input.value=i; input.dispatchEvent(new Event('input')); }
    });
    await page.waitForFunction(() => shipViewer.stats.sliderUpdates && !shipViewer.stats.moving);
    assert.deepEqual(await page.evaluate(() => {
      const {stats,state} = shipViewer;
      return [stats.sliderUpdates,stats.outlines,+state.at.toFixed(2), !stats.software || stats.draftFrames > 0];
    }), [1,2,-0.4,true]);
    await page.selectOption('#mission', 'landed');
    assert.match(await page.locator('#comparison').textContent(), /Both/);
    await page.locator('#g-vehicle').uncheck();
    await page.locator('#g-vehicle').check();
    await page.waitForFunction(() => window.seen === 'landed');
    assert.deepEqual(await page.evaluate(() => {
      const {parts,state,show,camera} = shipViewer;
      return [show('dock'),state.mission,state.picked,parts[1].copies.length,parts[1].visible,
              parts[1].pool[0].cap.visible,parts[1].pool[0].group.visible,parts[1].rowEl.hidden, camera.up.x];
    }), [false,'landed',-1,0,false,false,false,true,1]);
    await page.locator('#steps .enter').click();
    const position = await page.evaluate(() => {
      const {camera,controls} = shipViewer;
      camera.position.z += 2;
      controls.update();
      return camera.position.toArray();
    });
    await page.locator('#steps [title="Next step"]').click();
    await page.waitForFunction(() => window.seen === 'moving' && !shipViewer.stats.moving);
    assert.deepEqual(await page.evaluate(() => [location.hash,shipViewer.parts[0].copies[0].group.position.x]),
                     ['#moving/route', 1]);
    assert.ok(await page.evaluate(p => shipViewer.camera.position.toArray().every((x,i)=>Math.abs(x-p[i])<1e-8), position));
    await page.keyboard.press('p');
    await page.waitForFunction(() => document.getElementById('c').width === 1280);
    const before = await page.evaluate(() => shipViewer.stats.frames);
    await page.mouse.move(550,350);
    await page.mouse.down();
    await page.mouse.move(688,410);
    await page.mouse.up();
    await page.waitForFunction(n => shipViewer.stats.frames > n + 2 && !shipViewer.stats.moving, before);
    const frames = await page.evaluate(() => shipViewer.stats.frames);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => shipViewer.stats.frames), frames);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
"""
