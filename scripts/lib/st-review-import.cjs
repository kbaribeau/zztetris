'use strict';
// Packet-authoring helper, not a gameplay or Worker dependency.
const Practice = require('../../st-practice');
const Session = require('../../st-session');
const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function create(session, tail, caseId) {
  if (
    typeof caseId !== 'string' ||
    !/^[A-Za-z0-9][A-Za-z0-9_-]{0,89}$/.test(caseId)
  )
    throw new Error('A short stable case/position ID is required');
  return Practice.create(session, tail, {
    suggestedFileName: Session.exportFilename(caseId + '-coaching-export.json'),
  });
}
const labURL = 'https://kbaribeau.github.io/zztetris/st-lab.html';
function linkForJSON(json) {
  const data = Buffer.from(json, 'utf8').toString('base64url');
  // Keep portable links usable in a browser; larger packages remain files.
  return data.length <= 65536 ? labURL + '#st-import=' + data : null;
}
function controls(practice, id) {
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(id))
    throw new Error('A safe unique control ID is required');
  const parsed = Practice.prepare(practice);
  if (
    !practice.suggestedFileName ||
    parsed.session.suggestedFileName === Session.DEFAULT_EXPORT_FILENAME
  )
    throw new Error('A descriptive continuation-export filename is required');
  const link = linkForJSON(JSON.stringify(practice));
  const drop = link
    ? `<a id="import-${id}" href="${link}" draggable="true">Drag long-practice link</a> · `
    : '';
  return `<p class="actions">${drop}<a href="${id}/long-practice.json" download>Download long-practice JSON</a></p><p>Suggested export filename: <code>${escape(parsed.session.suggestedFileName)}</code></p>`;
}
module.exports = { create, controls, linkForJSON, labURL };
