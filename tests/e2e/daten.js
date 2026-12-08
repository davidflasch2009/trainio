'use strict';
const fs = require('fs');
const path = require('path');
const { check, pause, noViewError, appErrors, touch, swipe, round1, SHOTS, ROOT, read } = require('../lib/harness');

/* Datenwege mit echten Eingaben: Backup → alles löschen → wiederherstellen, Arrow-Import + Rückgängig, Gewichts-CSV */
async function dataFlow(page) {
  console.log('Datenwege');
  const count = () => page.evaluate(() => ({ w: Store.all('workouts').length, t: Store.all('templates').length, pr: Store.all('prs').length, prog: Store.all('progress').length, ex: Store.all('exercises').length, imp: Store.all('imports').length }));
  await page.evaluate(async () => {
    const ops = [];
    for (let i = 1; i <= 6; i++) { const st = Date.now() - i * 86400000 * 3; ops.push({ type: 'put', coll: 'workouts', id: 'dw' + i, doc: { date: isoDate(new Date(st)), startedAt: st, durationSec: 3000, name: 'Push', entries: [{ exerciseId: 'ex_bankdruecken', exerciseName: 'Bankdrücken', sets: [{ reps: 8, weightKg: 60 + i, done: true }] }] } }); }
    ops.push({ type: 'put', coll: 'templates', id: 'dt1', doc: { name: 'Push', exercises: [{ exerciseId: 'ex_bankdruecken', sets: 3, reps: '8', restSec: 90 }] } });
    await Store.batch(ops); await PR.recalcAll();
    Store.saveSettings({ design: 'plakat', theme: 'light' });
  });
  const before = await count();
  // Backup herunterladen
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => { Actions.backupJSON(); })]);
  const file = path.join(SHOTS, '..', `.backup-test-${process.pid}.json`);
  await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  check(bk.app === 'Trainio' && bk.data.workouts.length === before.w, `Backup enthält alle ${before.w} Workouts`);
  // Alles löschen: zwei Rückfragen, die zweite mit „LÖSCHEN"
  await page.evaluate(() => { Actions.deleteAll(); });
  await pause(page, 400); await page.click('.modal [data-x="ok"]'); await pause(page, 450);
  await page.fill('#cfmInput', 'LÖSCHEN'); await page.click('.modal [data-x="ok"]'); await pause(page, 900);
  const del = await count();
  check(del.w === 0 && del.t === 0 && del.ex > 300, 'Alles gelöscht, Übungs-Bibliothek neu angelegt', JSON.stringify(del));
  // Wiederherstellen: Datei → „Komplett ersetzen" → bestätigen
  page.once('filechooser', fc => fc.setFiles(file));
  await page.evaluate(() => { Actions.restoreJSON(); });
  await pause(page, 600); await page.click('.modal [data-k="replace"]'); await pause(page, 500); await page.click('.modal [data-x="ok"]'); await pause(page, 1500);
  const after = await count();
  fs.rmSync(file, { force: true });
  check(after.w === before.w && after.t === before.t && after.pr === before.pr, 'Backup wiederhergestellt (Workouts, Vorlagen, PRs)', JSON.stringify({ before, after }));
  check(await page.evaluate(() => S().design === 'schlicht' && S().theme === 'light'), 'Altes Design aus Backup auf Schlicht umgestellt, heller Modus übernommen');
  // Arrow-Import mit dem Beispiel, danach rückgängig
  await page.evaluate(() => { Actions.openArrow(); }); await pause(page, 500);
  await page.click('.modal [data-x="example"]'); await pause(page, 200);
  await page.click('.modal [data-x="validate"]'); await pause(page, 600);
  const c0 = await count();
  await page.click('#impCommit'); await pause(page, 2500);
  const c1 = await count();
  check(c1.w > c0.w && c1.imp === c0.imp + 1, `Arrow-Import: ${c1.w - c0.w} Workouts importiert`, JSON.stringify({ c0, c1 }));
  await page.evaluate(() => Modal.closeAll()); await pause(page, 400);
  await page.evaluate(() => { Actions.undoImport(); }); await pause(page, 500); await page.click('.modal [data-x="ok"]'); await pause(page, 1500);
  check((await count()).w === c0.w, 'Arrow-Import rückgängig gemacht');
  // Gewicht als CSV (Semikolon, Dezimalkomma)
  const csvFile = path.join(SHOTS, '..', `.gewicht-test-${process.pid}.csv`);
  fs.writeFileSync(csvFile, '"Datum";"Gewicht (kg)"\n"2026-10-01";"81,4"\n"2026-10-02";"81,1"\n"2026-10-03";"80,9"\n');
  const g0 = (await count()).prog;
  await page.evaluate(() => { Actions.bwImport(); }); await pause(page, 500);
  await page.setInputFiles('#bwiFile', csvFile); await pause(page, 600);
  if (await page.evaluate(() => !document.querySelector('.modal [data-x="go"]').disabled)) { await page.click('.modal [data-x="go"]'); await pause(page, 900); }
  fs.rmSync(csvFile, { force: true });
  check((await count()).prog === g0 + 3, 'Gewichts-CSV: 3 Werte importiert');
  await page.evaluate(() => Modal.closeAll());

  // Design wechseln, während Diagramme gezeichnet sind (früher: „Canvas is already in use")
  console.log('Design-Wechsel mit Diagrammen');
  await page.evaluate(() => App.go('progress'));
  await pause(page, 600);
  // Alle Diagramme sind sofort gezeichnet – auch unterhalb des Bildschirms, ohne Hinscrollen (sonst unscharf auf dem iPhone)
  const cv = await page.evaluate(() => typeof Chart === 'undefined' ? null : [...document.querySelectorAll('#tab-progress canvas')].filter(c => c.style.display !== 'none')
    .map(c => ({ id: c.id, drawn: !!Chart.getChart(c), below: c.getBoundingClientRect().top > innerHeight, sharp: Math.abs(c.width - c.clientWidth * devicePixelRatio) < 2 })));
  check(cv && cv.length && cv.every(c => c.drawn) && cv.some(c => c.below), `Diagramme sofort gezeichnet, auch unterhalb (${cv ? cv.length : 0})`, cv ? JSON.stringify(cv.filter(c => !c.drawn)) : 'Chart.js fehlt – npm install ausführen');
  check(cv && cv.every(c => c.sharp), 'Diagramme mit voller Pixeldichte', cv ? JSON.stringify(cv.filter(c => !c.sharp)) : '');
  await page.evaluate(() => openMoreSub('look'));
  await pause(page, 600);
  check(await page.locator('#tab-more [data-k="design"], #tab-more [data-k="accent"]').count() === 0, 'Darstellung bietet nur das Schwarz-Weiß-Design an');
  for (const [mode, bg] of [['dark', 'rgb(0, 0, 0)'], ['light', 'rgb(255, 255, 255)']]) {
    await page.click(`#tab-more [data-k="theme"][data-v="${mode}"]`);
    check(await page.evaluate(() => getComputedStyle(document.body).backgroundColor) === bg, `Hintergrund im Modus ${mode}`);
  }
  await page.evaluate(() => App.go('start'));
  const home = page.locator('#tab-start');
  await home.locator('.stat-grid > .stat').last().waitFor({ state: 'visible' });
  const stats = await home.evaluate(el => [...el.querySelectorAll('.stat-grid > .stat')].map(row => row.offsetTop));
  check(stats.length === 4 && stats.every((y, i) => !i || y > stats[i - 1]), 'Vier Kennzahlen stehen untereinander', JSON.stringify(stats));
  check(await home.locator('.home-workout').count() === 1 && await home.locator('[data-act="startNext"] svg').isVisible(), 'Start zeigt die jüngste Einheit und das nächste Training mit Kalender');
  const primary = home.locator('[data-act="startSheet"]');
  // Der Mauszeiger kann nach dem Tabwechsel über der Aktion stehen und ihre Hover-Fläche auslösen.
  await page.mouse.move(0, 0);
  // Warten, bis die Aktion ohne Fläche und mit Linie dasteht; sonst den gemessenen Stand melden
  const textAction = () => {
    const b = document.querySelector('#tab-start [data-act="startSheet"]'), c = b && getComputedStyle(b);
    return !!c && c.backgroundColor === 'rgba(0, 0, 0, 0)' && c.borderTopWidth === '1px' && c.borderTopStyle === 'solid';
  };
  const lineOk = await page.waitForFunction(textAction, null, { timeout: 5000 }).then(() => true, () => false);
  const line = await primary.evaluate(el => { const c = getComputedStyle(el); return `${c.backgroundColor} · ${c.borderTopWidth} ${c.borderTopStyle} · ${el.className}`; });
  check(lineOk, 'Workout starten als Textaktion mit Trennlinie', line);
  await page.evaluate(() => App.go('progress'));
  await pause(page, 600);
  const logged = await appErrors(page);
  check(!logged.length && !page.errors.length, 'keine Fehler beim Design-Wechsel', [...logged, ...page.errors].join(' | '));
}

module.exports = dataFlow;
