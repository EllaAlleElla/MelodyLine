/** MusicXML 3.1 export (opens in MuseScore, Sibelius, Finale, Dorico...). */
import { PPQ, type Project } from './types';
import { buildVoices, measureCount, type Piece } from './score';
import { keySignature } from './midi';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const TYPES: Record<number, [string, number]> = {
  1920: ['whole', 0], 1440: ['half', 1], 960: ['half', 0], 720: ['quarter', 1], 480: ['quarter', 0],
  360: ['eighth', 1], 240: ['eighth', 0], 180: ['16th', 1], 120: ['16th', 0], 90: ['32nd', 1], 60: ['32nd', 0],
  320: ['quarter', 0], 160: ['eighth', 0], 80: ['16th', 0],
};

function pitchXml(midi: number, flats: boolean): string {
  const sharpNames: [string, number][] = [['C', 0], ['C', 1], ['D', 0], ['D', 1], ['E', 0], ['F', 0], ['F', 1], ['G', 0], ['G', 1], ['A', 0], ['A', 1], ['B', 0]];
  const flatNames: [string, number][] = [['C', 0], ['D', -1], ['D', 0], ['E', -1], ['E', 0], ['F', 0], ['G', -1], ['G', 0], ['A', -1], ['A', 0], ['B', -1], ['B', 0]];
  const [step, alter] = (flats ? flatNames : sharpNames)[midi % 12];
  return `<pitch><step>${step}</step>${alter ? `<alter>${alter}</alter>` : ''}<octave>${Math.floor(midi / 12) - 1}</octave></pitch>`;
}

/** Split long values (dashes) into standard note types. */
function standardValues(ticks: number): number[] {
  const out: number[] = [];
  let left = ticks;
  while (left > 0) {
    const v = [1920, 1440, 960, 720, 480, 360, 320, 240, 180, 160, 120, 90, 80, 60].find((x) => x <= left);
    if (!v) break;
    out.push(v);
    left -= v;
  }
  return out;
}

export function exportMusicXml(project: Project): string {
  const key = keySignature(project.tonic, project.scaleId);
  const groups = project.groups.filter((g) => project.notes.some((n) => n.groupId === g.id));
  const total = measureCount(project);
  const partList: string[] = [];
  const parts: string[] = [];
  const list = groups.length ? groups : project.groups.slice(0, 1);

  list.forEach((group, gi) => {
    const id = `P${gi + 1}`;
    const drum = group.kind === 'drum';
    partList.push(`<score-part id="${id}"><part-name>${esc(group.name)}</part-name></score-part>`);
    const notes = project.notes.filter((n) => n.groupId === group.id);
    const voices = buildVoices(project, notes, total);
    const average = notes.length ? notes.reduce((s, n) => s + n.pitch, 0) / notes.length : 60;
    const clef = drum ? '<sign>percussion</sign>' : average < 55 ? '<sign>F</sign><line>4</line>' : '<sign>G</sign><line>2</line>';
    const measures: string[] = [];
    for (let m = 0; m < total; m++) {
      let xml = '';
      if (m === 0) {
        xml += `<attributes><divisions>${PPQ}</divisions><key><fifths>${key.fifths}</fifths><mode>${key.minor ? 'minor' : 'major'}</mode></key>`;
        xml += `<time><beats>${project.timeSig.numerator}</beats><beat-type>${project.timeSig.denominator}</beat-type></time><clef>${clef}</clef></attributes>`;
        if (gi === 0) {
          xml += `<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>${project.bpm}</per-minute></metronome></direction-type><sound tempo="${project.bpm}"/></direction>`;
        }
      }
      voices.forEach((voice, vi) => {
        const pieces: Piece[] = voice.measures[m];
        const length = pieces.reduce((s, p) => s + p.duration, 0);
        for (const piece of pieces) {
          const values = standardValues(piece.duration);
          values.forEach((ticks, k) => {
            const [type, dots] = TYPES[ticks];
            const tieStop = piece.notes.length > 0 && (piece.tied || k > 0);
            const tieStart = piece.notes.length > 0 && (piece.tie || k < values.length - 1);
            const triplet = ticks === 320 || ticks === 160 || ticks === 80;
            const heads = piece.notes.length ? [...piece.notes].reverse() : [null];
            heads.forEach((note, h) => {
              let n = '<note>';
              if (h > 0) n += '<chord/>';
              if (!note) n += '<rest/>';
              else if (drum) n += `<unpitched><display-step>${note.pitch < 38 ? 'F' : note.pitch < 42 ? 'C' : 'G'}</display-step><display-octave>${note.pitch < 38 ? 4 : 5}</display-octave></unpitched>`;
              else n += pitchXml(note.pitch, key.fifths < 0);
              n += `<duration>${ticks}</duration>`;
              if (tieStop) n += '<tie type="stop"/>';
              if (tieStart) n += '<tie type="start"/>';
              n += `<voice>${vi + 1}</voice><type>${type}</type>${'<dot/>'.repeat(dots)}`;
              if (triplet) n += '<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification>';
              if (tieStop || tieStart) n += `<notations>${tieStop ? '<tied type="stop"/>' : ''}${tieStart ? '<tied type="start"/>' : ''}</notations>`;
              if (note?.lyric && !tieStop) n += `<lyric><syllabic>single</syllabic><text>${esc(note.lyric)}</text></lyric>`;
              xml += `${n}</note>`;
            });
          });
        }
        if (vi < voices.length - 1) xml += `<backup><duration>${length}</duration></backup>`;
      });
      measures.push(`<measure number="${m + 1}">${xml}</measure>`);
    }
    parts.push(`<part id="${id}">${measures.join('')}</part>`);
  });

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">\n` +
    `<score-partwise version="3.1"><work><work-title>${esc(project.name)}</work-title></work>` +
    `<part-list>${partList.join('')}</part-list>${parts.join('')}</score-partwise>\n`
  );
}
