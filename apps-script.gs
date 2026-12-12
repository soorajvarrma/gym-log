// Gym Log -> Google Sheets receiver.
// Paste into Extensions > Apps Script of your Google Sheet, then Deploy > New deployment > Web app
// (Execute as: Me, Who has access: Anyone). Copy the /exec address into the app's Settings.

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sessions = sheet_(ss, 'Sessions', ['Session ID', 'Date', 'Workout', 'Duration (min)', 'Deload', 'Waist (cm)', 'Bodyweight (kg)', 'Sets']);
    const sets = sheet_(ss, 'Sets', ['Session ID', 'Date', 'Workout', 'Exercise', 'Set', 'Weight (kg)', 'Reps', 'Target weight', 'Target reps', 'Est. 1RM']);
    const body = sheet_(ss, 'Body', ['Date', 'Waist (cm)', 'Bodyweight (kg)']);

    const existing = new Set(sessions.getLastRow() > 1 ? sessions.getRange(2, 1, sessions.getLastRow() - 1, 1).getValues().map(r => r[0]) : []);
    let added = 0;
    (data.sessions || []).forEach(s => {
      if (existing.has(s.id)) return; // already uploaded, skip duplicates
      sessions.appendRow([s.id, s.date, s.day, s.durationMin, s.deload ? 'yes' : '', s.waist, s.bodyweight, s.sets.length]);
      const rows = s.sets.map(x => [s.id, s.date, s.day, x.exercise, x.set, x.weight, x.reps, x.targetWeight, x.targetReps, x.weight && x.reps ? Math.round(x.weight * (1 + x.reps / 30) * 10) / 10 : '']);
      if (rows.length) sets.getRange(sets.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
      if (s.waist !== '' || s.bodyweight !== '') body.appendRow([s.date, s.waist, s.bodyweight]);
      existing.add(s.id);
      added++;
    });
    return json_({ ok: true, added });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() { return json_({ ok: true, app: 'gymlog' }); }

function sheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sh;
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
