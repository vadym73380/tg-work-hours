/**
 * Google Apps Script Bridge for "ADN - Vadym Sonin"
 *
 * Syncs work shifts (OD, DO, Uwagi) and availability (DST / ND)
 * from the Telegram Mini App into Google Sheets WITHOUT touching
 * formulas in Column H (Liczba godzin), Suma rows, or formatting.
 */

// 1. Optional: Paste your Google Spreadsheet ID from the URL
//    https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit
//    Leave empty ('') if this script was created via Extensions -> Apps Script inside the sheet.
var SPREADSHEET_ID = '';

// 2. Secret token to protect your Web App endpoint (must match Settings in the Mini App).
var API_SECRET = 'CHANGE_ME_SECRET_TOKEN';

// 3. Optional: Force a specific tab name (e.g. '2026' or 'Arkusz1').
//    Leave empty ('') to auto-detect a tab matching the year (e.g. '2026'), or fallback to the first tab.
var DEFAULT_SHEET_NAME = '';

// Column numbers (1-based) matching "ADN - Vadym Sonin":
var COL_DATE_FALLBACK = 1; // Column A (Data)
var COL_AVAILABILITY = 3;  // Column C (DST / ND)
var COL_DATE_PRIMARY = 5;  // Column E (Data)
var COL_OD = 6;            // Column F (OD)
var COL_DO = 7;            // Column G (DO)
var COL_HOURS = 8;         // Column H (Liczba godzin) - READ ONLY! NEVER MODIFIED!
var COL_UWAGI = 9;         // Column I (Uwagi)

var FIRST_DATA_ROW = 3;

function doGet(e) {
  var params = (e && e.parameter) || {};
  var merged = {};
  var keys = Object.keys(params);
  for (var i = 0; i < keys.length; i++) {
    merged[keys[i]] = params[keys[i]];
  }
  if (params.payload) {
    try {
      var parsed = JSON.parse(params.payload);
      if (parsed && typeof parsed === 'object') {
        var pKeys = Object.keys(parsed);
        for (var j = 0; j < pKeys.length; j++) {
          merged[pKeys[j]] = parsed[pKeys[j]];
        }
      }
    } catch (err) {
      return jsonResponse_({ ok: false, error: 'Invalid JSON payload: ' + err.message });
    }
  }
  return handleRequest_(merged);
}

function doPost(e) {
  var body = {};
  try {
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    return jsonResponse_({ ok: false, error: 'Invalid JSON body: ' + err.message });
  }
  return handleRequest_(body);
}

function handleRequest_(payload) {
  try {
    var token = String(payload.token || '').trim();
    if (!API_SECRET || token !== API_SECRET) {
      return jsonResponse_({ ok: false, error: 'Unauthorized: невірний API-токен.' });
    }

    var ss = getSpreadsheet_();
    var action = String(payload.action || 'ping');

    if (action === 'ping') {
      var sheets = ss.getSheets().map(function (s) {
        return s.getName();
      });
      return jsonResponse_({
        ok: true,
        spreadsheetName: ss.getName(),
        sheets: sheets,
        timezone: ss.getSpreadsheetTimeZone(),
      });
    }

    if (action === 'read') {
      return handleRead_(ss, payload);
    }

    if (action === 'upsert') {
      return handleUpsert_(ss, payload);
    }

    return jsonResponse_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function getSpreadsheet_() {
  if (SPREADSHEET_ID && SPREADSHEET_ID.trim() !== '') {
    return SpreadsheetApp.openById(SPREADSHEET_ID.trim());
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (!active) {
    throw new Error('SPREADSHEET_ID не вказано, і скрипт не привʼязаний до таблиці.');
  }
  return active;
}

function resolveSheet_(ss, year, explicitSheetName) {
  if (explicitSheetName && String(explicitSheetName).trim() !== '') {
    var byExplicit = ss.getSheetByName(String(explicitSheetName).trim());
    if (!byExplicit) {
      throw new Error('Аркуш "' + explicitSheetName + '" не знайдено.');
    }
    return byExplicit;
  }

  if (DEFAULT_SHEET_NAME && DEFAULT_SHEET_NAME.trim() !== '') {
    var byDefault = ss.getSheetByName(DEFAULT_SHEET_NAME.trim());
    if (byDefault) return byDefault;
  }

  var allSheets = ss.getSheets();
  if (year) {
    var yearStr = String(year);
    for (var i = 0; i < allSheets.length; i++) {
      if (allSheets[i].getName().trim() === yearStr) {
        return allSheets[i];
      }
    }
    for (var j = 0; j < allSheets.length; j++) {
      if (allSheets[j].getName().indexOf(yearStr) !== -1) {
        return allSheets[j];
      }
    }
  }

  if (allSheets.length === 0) {
    throw new Error('У таблиці немає жодного аркуша.');
  }
  return allSheets[0];
}

function readSheetRows_(sheet, tz, year, month, onlyPopulated) {
  var lastRow = sheet.getLastRow();
  if (lastRow < FIRST_DATA_ROW) {
    return [];
  }

  var numRows = lastRow - FIRST_DATA_ROW + 1;
  var values = sheet.getRange(FIRST_DATA_ROW, 1, numRows, COL_UWAGI).getValues();
  var displayValues = sheet.getRange(FIRST_DATA_ROW, 1, numRows, COL_UWAGI).getDisplayValues();
  var rows = [];

  for (var i = 0; i < values.length; i++) {
    var rowNum = FIRST_DATA_ROW + i;
    var rowVals = values[i];
    var rowDisp = displayValues[i];

    var dateIso =
      parseSheetDateToIso_(rowVals[COL_DATE_PRIMARY - 1], tz) ||
      parseSheetDateToIso_(rowDisp[COL_DATE_PRIMARY - 1], tz) ||
      parseSheetDateToIso_(rowVals[COL_DATE_FALLBACK - 1], tz) ||
      parseSheetDateToIso_(rowDisp[COL_DATE_FALLBACK - 1], tz);

    if (!dateIso) continue;

    if (year) {
      var parts = dateIso.split('-');
      if (Number(parts[0]) !== year) continue;
      if (month && Number(parts[1]) !== month) continue;
    }

    var od = formatCellTime_(rowVals[COL_OD - 1], tz) || formatCellTime_(rowDisp[COL_OD - 1], tz);
    var doTime = formatCellTime_(rowVals[COL_DO - 1], tz) || formatCellTime_(rowDisp[COL_DO - 1], tz);
    var uwagi = String(rowDisp[COL_UWAGI - 1] || '').trim();
    var availRaw = String(rowDisp[COL_AVAILABILITY - 1] || '').trim().toUpperCase();
    var availability = availRaw === 'DST' || availRaw === 'ND' ? availRaw : '';

    if (onlyPopulated && !od && !doTime && !uwagi && !availability) {
      continue;
    }

    rows.push({
      date: dateIso,
      od: od,
      do: doTime,
      uwagi: uwagi,
      availability: availability,
      row: rowNum,
    });
  }

  return rows;
}

function handleRead_(ss, payload) {
  var year = payload.year ? Number(payload.year) : null;
  var month = payload.month ? Number(payload.month) : null;
  var onlyPopulated = payload.onlyPopulated === true || payload.onlyPopulated === 'true';
  var allSheetsRequested = payload.allSheets === true || payload.allSheets === 'true';
  var allSheetsMode =
    allSheetsRequested &&
    (!payload.sheetName || String(payload.sheetName).trim() === '') &&
    (!DEFAULT_SHEET_NAME || DEFAULT_SHEET_NAME.trim() === '');

  var tz = ss.getSpreadsheetTimeZone();

  if (allSheetsMode) {
    var allSheets = ss.getSheets();
    var combinedRows = [];
    var sheetsRead = [];
    for (var s = 0; s < allSheets.length; s++) {
      var sh = allSheets[s];
      var sheetRows = readSheetRows_(sh, tz, year, month, onlyPopulated);
      if (sheetRows.length > 0) {
        sheetsRead.push(sh.getName());
        for (var r = 0; r < sheetRows.length; r++) {
          combinedRows.push(sheetRows[r]);
        }
      }
    }
    return jsonResponse_({
      ok: true,
      sheetName: sheetsRead.join(', '),
      sheetsRead: sheetsRead,
      rows: combinedRows,
    });
  }

  var sheet = resolveSheet_(ss, year, payload.sheetName);
  var rows = readSheetRows_(sheet, tz, year, month, onlyPopulated);

  return jsonResponse_({
    ok: true,
    sheetName: sheet.getName(),
    sheetsRead: [sheet.getName()],
    rows: rows,
  });
}

function handleUpsert_(ss, payload) {
  var entries = Array.isArray(payload.entries) ? payload.entries : [];
  if (entries.length === 0) {
    return jsonResponse_({ ok: true, updated: 0, notFound: [] });
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);

  try {
    var tz = ss.getSpreadsheetTimeZone();
    var explicitSheetName = payload.sheetName;

    // Group entries by target sheet name (in case entries span years)
    var groups = {};
    for (var i = 0; i < entries.length; i++) {
      var entry = entries[i];
      if (!entry || !entry.date) continue;
      var year = Number(String(entry.date).slice(0, 4));
      var targetSheet = resolveSheet_(ss, year, explicitSheetName);
      var sName = targetSheet.getName();
      if (!groups[sName]) {
        groups[sName] = { sheet: targetSheet, items: [] };
      }
      groups[sName].items.push(entry);
    }

    var totalUpdated = 0;
    var notFound = [];
    var lastSheetName = '';

    var sheetKeys = Object.keys(groups);
    for (var g = 0; g < sheetKeys.length; g++) {
      var group = groups[sheetKeys[g]];
      var sheet = group.sheet;
      lastSheetName = sheet.getName();

      var dateRowMap = buildDateRowMap_(sheet, tz);

      for (var k = 0; k < group.items.length; k++) {
        var item = group.items[k];
        var targetRow = dateRowMap[item.date];

        if (!targetRow) {
          notFound.push(item.date);
          continue;
        }

        if (item.clearShift === true) {
          sheet.getRange(targetRow, COL_OD).clearContent();
          sheet.getRange(targetRow, COL_DO).clearContent();
          if (typeof item.uwagi === 'string') {
            if (item.uwagi.trim() === '') {
              sheet.getRange(targetRow, COL_UWAGI).clearContent();
            } else {
              sheet.getRange(targetRow, COL_UWAGI).setValue(item.uwagi);
            }
          }
        } else if (typeof item.od === 'string' && typeof item.do === 'string') {
          var odVal = toSheetsTimeString_(item.od);
          var doVal = toSheetsTimeString_(item.do);
          if (odVal) {
            sheet.getRange(targetRow, COL_OD).setValue(odVal);
          } else {
            sheet.getRange(targetRow, COL_OD).clearContent();
          }
          if (doVal) {
            sheet.getRange(targetRow, COL_DO).setValue(doVal);
          } else {
            sheet.getRange(targetRow, COL_DO).clearContent();
          }

          if (typeof item.uwagi === 'string') {
            if (item.uwagi.trim() === '') {
              sheet.getRange(targetRow, COL_UWAGI).clearContent();
            } else {
              sheet.getRange(targetRow, COL_UWAGI).setValue(item.uwagi);
            }
          }
        }

        // Update Column C (DST / ND) ONLY when explicitly provided
        if (typeof item.availability === 'string') {
          var av = item.availability.trim().toUpperCase();
          if (av === 'DST' || av === 'ND') {
            sheet.getRange(targetRow, COL_AVAILABILITY).setValue(av);
          } else if (av === '') {
            sheet.getRange(targetRow, COL_AVAILABILITY).clearContent();
          }
        }

        totalUpdated++;
      }
    }

    return jsonResponse_({
      ok: true,
      sheetName: lastSheetName,
      updated: totalUpdated,
      notFound: notFound,
    });
  } finally {
    lock.releaseLock();
  }
}

function buildDateRowMap_(sheet, tz) {
  var map = {};
  var lastRow = sheet.getLastRow();
  if (lastRow < FIRST_DATA_ROW) return map;

  var numRows = lastRow - FIRST_DATA_ROW + 1;
  var valsE = sheet.getRange(FIRST_DATA_ROW, COL_DATE_PRIMARY, numRows, 1).getValues();
  var dispE = sheet.getRange(FIRST_DATA_ROW, COL_DATE_PRIMARY, numRows, 1).getDisplayValues();
  var valsA = sheet.getRange(FIRST_DATA_ROW, COL_DATE_FALLBACK, numRows, 1).getValues();
  var dispA = sheet.getRange(FIRST_DATA_ROW, COL_DATE_FALLBACK, numRows, 1).getDisplayValues();

  for (var i = 0; i < numRows; i++) {
    var rowNum = FIRST_DATA_ROW + i;
    var iso =
      parseSheetDateToIso_(valsE[i][0], tz) ||
      parseSheetDateToIso_(dispE[i][0], tz) ||
      parseSheetDateToIso_(valsA[i][0], tz) ||
      parseSheetDateToIso_(dispA[i][0], tz);

    if (iso && !map[iso]) {
      map[iso] = rowNum;
    }
  }

  return map;
}

function parseSheetDateToIso_(value, tz) {
  if (!value) return null;

  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, tz, 'yyyy-MM-dd');
  }

  var str = String(value).trim();
  if (!str) return null;

  // Match "wtorek, 1.12.2026" or "04.12.2026"
  var dotMatch = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(str);
  if (dotMatch) {
    var d = ('0' + Number(dotMatch[1])).slice(-2);
    var m = ('0' + Number(dotMatch[2])).slice(-2);
    var y = dotMatch[3];
    return y + '-' + m + '-' + d;
  }

  // Match ISO "YYYY-MM-DD"
  var isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (isoMatch) {
    return str;
  }

  return null;
}

function formatCellTime_(value, tz) {
  if (value === null || value === undefined || value === '') return '';

  if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, tz, 'HH:mm');
  }

  var str = String(value).trim();
  var match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(str);
  if (!match) return '';

  var h = ('0' + Number(match[1])).slice(-2);
  var m = match[2];
  return h + ':' + m;
}

function toSheetsTimeString_(hhmm) {
  var str = String(hhmm || '').trim();
  if (!str) return '';
  var match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(str);
  if (!match) return '';
  var h = ('0' + Number(match[1])).slice(-2);
  var m = match[2];
  var s = match[3] || '00';
  return h + ':' + m + ':' + s;
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
