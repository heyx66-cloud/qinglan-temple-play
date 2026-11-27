(function (root) {
  'use strict';
  const key = 'dengyu.tree-wishes.v1';
  const hitMin = .53, hitMax = .79;
  const maxEntries = 24;
  const powerAt = elapsed => 1 - Math.abs(2 * ((Math.max(0, elapsed) % 2450) / 2450) - 1);
  const outcome = power => power < hitMin ? 'short' : power > hitMax ? 'long' : 'hit';

  function create({ getScene, openPanel, closePanel, announce, node, button, idleInput, setWishMode, tap }) {
    const aimRate = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches ? .58 : 1;
    let draft = '', mode = '', overlay, marker, fill, hint, throwButton, lastTime, aimElapsed, flight;
    let loaded = false, storage, storageIssue = false, wishes = [];
    const hanging = [];
    let parts;
    try { storage = root.localStorage; } catch (_) { storageIssue = true; }

    function readWishes() {
      if (!storage) throw new Error('愿望存储不可用');
      const data = JSON.parse(storage.getItem(key) || '[]');
      if (!Array.isArray(data) || data.some(entry => !entry || typeof entry.text !== 'string' || !entry.text.trim() || entry.text.length > 80 || !Number.isInteger(entry.branch) || entry.branch < 0)) {
        throw new Error('愿望存储格式异常');
      }
      return data.slice(-maxEntries);
    }
    function drawArchive() {
      hanging.forEach(group => hangingDisplay.remove(group));
      hanging.length = 0;
      wishes.slice(-8).forEach((entry, i, entries) => attach(entry, entries.slice(0, i).filter(other => other.branch === entry.branch).length));
    }
    function load() {
      if (loaded) return;
      loaded = true;
      try { wishes = readWishes(); } catch (_) { storageIssue = true; }
      drawArchive();
    }

    function materials() {
      if (parts) return parts;
      const T = getScene().T;
      const paper = new T.MeshPhongMaterial({ color: '#e2a18b', side: T.DoubleSide, shininess: 5 });
      const edge = new T.MeshPhongMaterial({ color: '#f7d8ab', side: T.DoubleSide, shininess: 7 });
      const cord = new T.MeshPhongMaterial({ color: '#c68156', shininess: 8 });
      const light = new T.MeshBasicMaterial({ color: '#fbe4a0', transparent: true, opacity: .86, depthWrite: false });
      parts = {
        paper, edge, cord, light,
        card: new T.PlaneGeometry(.24, .38), band: new T.PlaneGeometry(.19, .045), tie: new T.CylinderGeometry(.009, .009, .16, 5),
        ring: new T.TorusGeometry(.145, .011, 5, 24)
      };
      return parts;
    }
    let hangingDisplay, hangingMaterials, detachHanging;
    function tag(attached) {
      const scene = getScene(), T = scene.T, parts = materials(), group = new T.Group();
      if (attached && !hangingDisplay) {
        hangingDisplay = new T.Group();
        hangingMaterials = { ...parts, paper: parts.paper.clone(), edge: parts.edge.clone(), cord: parts.cord.clone() };
        detachHanging = scene.attachWishDisplay(hangingDisplay, [hangingMaterials.paper, hangingMaterials.edge, hangingMaterials.cord]);
      }
      const m = attached ? hangingMaterials : parts;
      group.name = 'wish-paper';
      const card = new T.Mesh(m.card, m.paper); card.position.y = -.30;
      const band = new T.Mesh(m.band, m.edge); band.position.set(0, -.18, .004);
      const tie = new T.Mesh(m.tie, m.cord); tie.position.y = -.075;
      group.add(tie, card, band);
      return group;
    }
    function targetAt(index) {
      const scene = getScene(), target = scene.wishTargets[index % scene.wishTargets.length];
      return new scene.T.Vector3(target.x, target.y, target.z);
    }
    function nextBranch() {
      const count = getScene().wishTargets.length;
      return wishes.length ? (wishes[wishes.length - 1].branch + 1) % count : 0;
    }
    function attach(entry, offset) {
      const scene = getScene();
      if (!scene.wishTargets.length) return;
      const group = tag(true);
      group.name = 'hanging-wish'; group.position.copy(targetAt(entry.branch));
      group.position.x += (offset % 3) * .065;
      group.rotation.y = (.34 - offset * .09);
      hangingDisplay.add(group);
      hanging.push(group);
      if (hanging.length > 8) hangingDisplay.remove(hanging.shift());
    }

    function open() {
      if (mode) { cancel(); return; }
      if (!idleInput()) return;
      const host = openPanel('wish-write', '写下愿望'); if (!host) return;
      const body = node('div', 'plain-panel wish-write');
      body.append(node('h1', 'panel-title', '写下愿望'));
      const label = node('label', 'wish-field-label', '愿望'); label.htmlFor = 'wish-draft';
      const paper = node('textarea', 'wish-field');
      paper.id = 'wish-draft'; paper.maxLength = 80; paper.value = draft; paper.rows = 4;
      const under = node('div', 'wish-field-hint', '仅保存在当前浏览器');
      const actions = node('div', 'panel-actions');
      const go = button('primary', '带到树下', () => {
        draft = paper.value.trim();
        if (!draft || draft.length > 80) return;
        closePanel();
        if (!getScene().goToStation('wish')) { announce('暂时走不到树下，换个位置再试'); return; }
        mode = 'walking'; setWishMode(true); showTravel();
      });
      go.disabled = !draft.trim();
      paper.addEventListener('input', () => { draft = paper.value; go.disabled = !draft.trim(); });
      actions.append(go);
      body.append(label, paper, under, actions);
      if (wishes.length) {
        const archive = node('details', 'wish-archive'), summary = node('summary', '', '树上的愿望');
        const list = node('ul', '');
        wishes.slice().reverse().forEach(entry => list.append(node('li', '', entry.text)));
        archive.append(summary, list); body.append(archive);
      }
      host.append(body);
      paper.focus({ preventScroll: true });
    }
    function baseOverlay() {
      if (overlay) overlay.remove();
      overlay = node('div', 'wish-dock');
      document.getElementById('world').append(overlay);
      document.body.classList.add('wish-active');
      return overlay;
    }
    function showTravel() {
      const host = baseOverlay();
      const status = node('span', '', '前往许愿树'); status.setAttribute('role', 'status');
      host.append(status, button('wish-quiet', '取消', cancel));
    }
    function beginAim() {
      const scene = getScene(), T = scene.T;
      mode = 'aim'; aimElapsed = 0; lastTime = performance.now();
      scene.setWishCamera(true);
      if (!marker) {
        marker = new T.Mesh(materials().ring, materials().light);
        marker.name = 'wish-branch-target'; scene.scene.add(marker);
      }
      marker.position.copy(targetAt(nextBranch())); marker.visible = true;
      const host = baseOverlay(); host.classList.add('wish-aim');
      hint = node('div', 'wish-hint', '光点进金色区时投出'); hint.setAttribute('role', 'status');
      const meter = node('div', 'wish-meter'); meter.setAttribute('aria-hidden', 'true');
      const windowBand = node('div', 'wish-window');
      windowBand.style.left = hitMin * 100 + '%'; windowBand.style.width = (hitMax - hitMin) * 100 + '%';
      fill = node('i', 'wish-power'); meter.append(windowBand, fill);
      const actions = node('div', 'wish-aim-actions');
      throwButton = button('primary', '投出愿望', release);
      actions.append(throwButton, button('wish-quiet', '离开', cancel));
      host.append(hint, meter, actions); throwButton.focus({ preventScroll: true });
    }
    function release() {
      if (mode !== 'aim') return;
      const scene = getScene(), T = scene.T, branch = nextBranch();
      const result = outcome(powerAt(aimElapsed));
      const actor = scene.player.group.position;
      const start = new T.Vector3(actor.x + .12, actor.y + 1.23, actor.z - .17);
      const target = targetAt(branch), finish = target.clone();
      if (result !== 'hit') {
        const scale = result === 'short' ? .57 : 1.44;
        finish.x = start.x + (target.x - start.x) * scale;
        finish.z = start.z + (target.z - start.z) * scale;
        finish.y = scene._heightAt(finish.x, finish.z) + .29;
      }
      const group = tag(); group.position.copy(start); scene.scene.add(group);
      const lift = result === 'long' ? 3.35 : result === 'short' ? 1.4 : 1.05;
      flight = { group, start, finish, branch, result, lift, time: 0 };
      mode = 'flight'; lastTime = performance.now();
      marker.visible = false; throwButton.disabled = true; hint.textContent = '愿笺飞起';
      scene.launchPoseUntil = scene.elapsed + .45;
    }
    function finishFlight() {
      const scene = getScene(), result = flight.result;
      scene.scene.remove(flight.group);
      if (result === 'hit') {
        const entry = { text: draft, branch: flight.branch };
        let saved = false;
        try {
          if (!storageIssue) {
            const latest = readWishes().concat(entry).slice(-maxEntries);
            storage.setItem(key, JSON.stringify(latest));
            wishes = latest; saved = true;
          }
        } catch (_) {}
        if (!saved) wishes = wishes.concat(entry).slice(-maxEntries);
        drawArchive();
        draft = ''; flight = null; leave(); tap(true);
        announce(saved ? '愿望挂上了枝头' : '愿望已挂上，本次未能保存到浏览器');
      } else {
        flight = null; beginAim();
        hint.textContent = result === 'short' ? '差一点够到树枝，再试一次' : '飞过树枝了，试着早一点放手';
      }
    }
    function update(next) {
      if (!getScene()) return;
      load();
      const scene = getScene();
      hanging.forEach((group, i) => { group.rotation.z = Math.sin(scene.elapsed * 1.7 + i) * .095; });
      if (mode === 'walking') {
        if (!next.stationMoving && !next.stationTarget) {
          if (next.station === 'wish') beginAim();
          else { leave(); announce('还没到树下，换个位置再试'); }
        }
        return;
      }
      if (mode !== 'aim' && mode !== 'flight') return;
      const now = performance.now(), dt = Math.min(50, Math.max(0, now - lastTime)); lastTime = now;
      if (mode === 'aim') {
        aimElapsed += dt * aimRate; fill.style.left = powerAt(aimElapsed) * 100 + '%';
        marker.quaternion.copy(scene.camera.quaternion);
        marker.scale.setScalar(1 + Math.sin(scene.elapsed * 4) * .13);
      } else {
        flight.time += dt;
        const u = Math.min(1, flight.time / (flight.result === 'hit' ? 910 : 1060));
        flight.group.position.copy(flight.start).lerp(flight.finish, u);
        flight.group.position.y += flight.lift * 4 * u * (1 - u);
        flight.group.rotation.set(Math.sin(u * 9) * .68, u * Math.PI * 2, Math.sin(u * 11) * .55);
        if (u >= 1) finishFlight();
      }
    }
    function leave() {
      const scene = getScene();
      mode = '';
      if (overlay) { overlay.remove(); overlay = null; }
      if (marker) marker.visible = false;
      scene.setWishCamera(false);
      document.body.classList.remove('wish-active'); setWishMode(false);
      document.getElementById('wish').focus({ preventScroll: true });
    }
    function cancel() {
      if (!mode || mode === 'flight') return false;
      if (mode === 'walking') getScene().cancelStation();
      leave(); return true;
    }
    function dispose() {
      const scene = getScene();
      if (overlay) overlay.remove();
      if (marker) scene.scene.remove(marker);
      if (flight) scene.scene.remove(flight.group);
      if (detachHanging) detachHanging();
      hanging.length = 0; hangingDisplay = hangingMaterials = detachHanging = null;
      if (parts) Object.values(parts).forEach(resource => resource.dispose());
      parts = null; marker = null; flight = null; mode = '';
    }
    return { open, update, cancel, close() {}, dispose, getState: () => ({ mode, power: mode === 'aim' ? powerAt(aimElapsed) : null, count: wishes.length }) };
  }

  const api = { create, powerAt, outcome };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TempleWish = api;
})(typeof window !== 'undefined' ? window : globalThis);
