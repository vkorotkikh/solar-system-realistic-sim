const pct = value => Math.round(100*value) + '%';

// The yard and flight have separate clocks and damage states. Both controls
// follow the most recent breach until the operator picks another sector.
export function createIsolationControls(container, {beforeChange,onChange,signal} = {}) {
  const picker = document.createElement('select');
  picker.setAttribute('aria-label','Pressure sector');
  picker.style.cssText = 'flex:1 1 13em;min-width:0;max-width:19em;font-size:min(1em,13px)';
  const seal = document.createElement('button');
  seal.type = 'button';
  seal.className = 'button';
  seal.style.flex = 'none';
  const auto = document.createElement('input');
  auto.type = 'checkbox';
  const label = document.createElement('label');
  label.append(auto,' Auto-seal');
  label.title = 'Automatically close breached sectors. Turning this off opens them to their pressure zones.';
  const status = document.createElement('span');
  status.style.cssText = 'font-variant-numeric:tabular-nums;font-size:min(1em,12px)';
  container.style.alignItems = 'center';
  container.replaceChildren(picker,seal,label,status);

  let system, last;
  const sectors = new Map();
  function connect(isolation) {
    system = isolation;
    sectors.clear();
    picker.replaceChildren();
    for (const zone of system.zones) {
      const group = document.createElement('optgroup');
      group.label = zone.id+' · '+zone.name+' · '+zone.decks[0]+'–'+zone.decks.at(-1);
      for (const sector of system.sectors) {
        if (sector.zone !== zone.id) continue;
        const name = sector.deck+' · '+sector.name;
        const option = new Option(name,sector.id);
        group.append(option);
        sectors.set(sector.id,{sector,zone,option,name});
      }
      picker.append(group);
    }
  }

  function report() {
    const {sector,zone,name} = sectors.get(picker.value);
    const action = sector.sealed ? 'Open sector' : 'Seal sector';
    const text = (sector.health < 1 ? 'Breach · ' : '') + (sector.sealed ? 'Sealed ' : 'Open ') +
      pct(sector.pressure)+' air · '+zone.id+' '+pct(zone.pressure);
    if (picker.title !== name) picker.title = name;
    if (status.textContent !== text) status.textContent = text;
    if (seal.textContent !== action) seal.textContent = action;
    if (auto.checked !== system.autoSeal) auto.checked = system.autoSeal;
  }

  picker.addEventListener('change',report,{signal});
  seal.addEventListener('click',() => {
    beforeChange?.();
    const {sector} = sectors.get(picker.value);
    system.setSealed(sector.id,!sector.sealed);
    report();
    onChange?.();
  },{signal});
  auto.addEventListener('change',() => {
    beforeChange?.();
    system.setAutoSeal(auto.checked);
    report();
    onChange?.();
  },{signal});

  return model => {
    if (model.isolation !== system) connect(model.isolation);
    const hit = model.history.at(-1);
    if (hit !== last) {
      last = hit;
      const first = hit?.affected.find(c => c.sectorIds?.length);
      if (first) picker.value = first.sectorIds[0];
      for (const {sector,option,name} of sectors.values()) {
        const text = name + (sector.health < 1 ? ' · breach' : '');
        if (option.text !== text) option.text = text;
      }
    }
    report();
  };
}
