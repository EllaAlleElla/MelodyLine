/** Opening, creating, importing and exporting projects. */
import { type Project, newProject, normalizeProject } from '../core/types';
import { exportMidi, importMidi } from '../core/midi';
import { exportJianpuText, parseJianpu } from '../core/jianpuText';
import { PAGE_H, PAGE_W, renderJianpu, stackPages } from '../core/jianpuSvg';
import { exportMusicXml } from '../core/musicxml';
import { exportUst, importUst } from '../core/ust';
import { renderWav, player, setUtauBank } from '../audio/player';
import { UtauBank, decodeOto, parseOto } from '../audio/utau';
import { bridge, type Voicebank } from './bridge';
import { withPreferredSounds, type ExportFormat } from './settings';
import { L, flushSave, getState, markSaved, setState, toast } from './store';

export function enterProject(id: string, project: Project) {
  markSaved(project);
  const pitches = project.notes.filter((n) => project.groups.find((g) => g.id === n.groupId)?.kind !== 'drum').map((n) => n.pitch);
  const center = pitches.length ? pitches.reduce((a, b) => a + b, 0) / pitches.length : 67;
  setState({
    page: 'work',
    projectId: id,
    project,
    past: [],
    future: [],
    selection: new Set(),
    highlight: new Set(),
    activeGroupId: (project.groups.find((g) => g.kind !== 'drum') ?? project.groups[0]).id,
    cursor: 0,
    pasteAt: null,
    clip: null,
    view: { ...getState().view, scrollX: 0, centerPitch: center },
  });
}

export async function openProject(id: string) {
  try {
    enterProject(id, normalizeProject(JSON.parse(await bridge.readProject(id))));
  } catch (e) {
    toast(L('打开失败：', 'Could not open: ') + (e as Error).message);
  }
}

export async function createProject(project: Project) {
  const id = await bridge.createProject(project.name, JSON.stringify(project));
  enterProject(id, project);
}

export const blankProject = (name: string) =>
  withPreferredSounds(newProject(name, getState().settings.language), getState().settings.defaultInstruments);

export async function closeProject() {
  player.stop();
  await flushSave();
  setState({ page: 'home', project: null, projectId: null });
}

const stem = (name: string) => name.replace(/\.[^.]+$/, '');

export async function importFile() {
  const file = await bridge.openFile([
    { name: L('可导入的文件', 'Importable files'), extensions: ['mid', 'midi', 'rmi', 'ust', 'txt', 'json'] },
    { name: 'MIDI', extensions: ['mid', 'midi', 'rmi'] },
    { name: 'UTAU', extensions: ['ust'] },
    { name: L('简谱文本', 'Numbered notation text'), extensions: ['txt'] },
    { name: L('旋律线工程', 'MelodyLine project'), extensions: ['json'] },
  ]);
  if (!file) return;
  const lang = getState().settings.language;
  const ext = file.name.split('.').pop()!.toLowerCase();
  try {
    let project: Project;
    let warnings: string[] = [];
    if (ext === 'ust') project = importUst(file.bytes, stem(file.name), lang);
    else if (ext === 'txt') {
      ({ project, warnings } = parseJianpu(decodeOto(file.bytes), undefined, lang));
      project.name = stem(file.name);
      if (!project.notes.length) throw new Error(L('没有读到音符', 'No notes found'));
    } else if (ext === 'json') {
      project = normalizeProject(JSON.parse(new TextDecoder().decode(file.bytes)));
      project.recordings = [];
    } else if (['mid', 'midi', 'rmi'].includes(ext)) ({ project, warnings } = importMidi(file.bytes, stem(file.name), lang));
    else throw new Error(L('不支持的格式。Cakewalk 的 .cwp 请先“另存为 MIDI”', 'Unsupported format. Save Cakewalk .cwp files as MIDI first'));
    // Notation text and UST carry no sounds of their own; MIDI and project files do.
    if (ext === 'ust' || ext === 'txt') project = withPreferredSounds(project, getState().settings.defaultInstruments);
    await flushSave();
    await createProject(project);
    toast(warnings.length ? warnings.join('；') : L('导入成功，已建立新工程', 'Imported into a new project'));
  } catch (e) {
    toast(L('导入失败：', 'Import failed: ') + (e as Error).message);
  }
}

async function svgToPng(svg: string, width: number, height: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    // Canvas height is limited, so very long songs get a smaller scale.
    const scale = Math.min(2, 30000 / height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const g = canvas.getContext('2d')!;
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('PNG'))), 'image/png'));
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const EXPORT_FORMATS: { id: ExportFormat; ext: string; zh: string; en: string; noteZh: string; noteEn: string }[] = [
  { id: 'midi', ext: 'mid', zh: 'MIDI 工程（Cakewalk / FL Studio）', en: 'MIDI (Cakewalk / FL Studio)', noteZh: '在 Cakewalk 里直接“打开”即可，每个分组是一条音轨', noteEn: 'Open it directly in Cakewalk; one track per group' },
  { id: 'pdf', ext: 'pdf', zh: '简谱 PDF', en: 'Numbered score, PDF', noteZh: 'A4 排版，适合打印', noteEn: 'A4 pages for printing' },
  { id: 'png', ext: 'png', zh: '简谱图片 PNG', en: 'Numbered score, PNG', noteZh: '长图，适合分享', noteEn: 'One tall image' },
  { id: 'svg', ext: 'svg', zh: '简谱矢量图 SVG', en: 'Numbered score, SVG', noteZh: '无限放大不模糊', noteEn: 'Vector image' },
  { id: 'txt', ext: 'txt', zh: '简谱文本 TXT', en: 'Numbered notation text', noteZh: '可以再导入回本软件', noteEn: 'Can be imported again' },
  { id: 'musicxml', ext: 'musicxml', zh: '五线谱 MusicXML', en: 'MusicXML (staff notation)', noteZh: 'MuseScore 等打谱软件', noteEn: 'MuseScore and other notation apps' },
  { id: 'wav', ext: 'wav', zh: '音频 WAV', en: 'Audio, WAV', noteZh: '用内置音色渲染', noteEn: 'Rendered with the built-in sounds' },
  { id: 'ust', ext: 'ust', zh: 'UTAU 工程 UST', en: 'UTAU sequence, UST', noteZh: '导出当前选中的分组（单声部）', noteEn: 'The active group (monophonic)' },
  { id: 'project', ext: 'json', zh: '旋律线工程备份', en: 'MelodyLine project backup', noteZh: '不含录音文件', noteEn: 'Without recordings' },
];

export async function exportAs(format: ExportFormat, groupIds?: string[]) {
  const { project, activeGroupId, settings } = getState();
  if (!project) return;
  const info = EXPORT_FORMATS.find((f) => f.id === format)!;
  try {
    const text = (s: string) => new TextEncoder().encode(s);
    const only = (p: Project): Project =>
      groupIds
        ? { ...p, groups: p.groups.filter((g) => groupIds.includes(g.id)), notes: p.notes.filter((n) => groupIds.includes(n.groupId)) }
        : p;
    const target = only(project);
    const score = () => renderJianpu(target, { lang: settings.language });
    let bytes: Uint8Array;
    if (format === 'midi') bytes = exportMidi(target);
    else if (format === 'pdf') bytes = await bridge.renderPdf(score());
    else if (format === 'svg') bytes = text(stackPages(score()).svg);
    else if (format === 'png') {
      const pages = score();
      const s = stackPages(pages);
      bytes = await svgToPng(s.svg, PAGE_W, PAGE_H * pages.length);
    } else if (format === 'txt') bytes = text('﻿' + exportJianpuText(target));
    else if (format === 'musicxml') bytes = text(exportMusicXml(target));
    else if (format === 'wav') {
      toast(L('正在渲染音频…', 'Rendering audio…'));
      bytes = await renderWav(target);
    } else if (format === 'ust') {
      if (!project.notes.some((n) => n.groupId === activeGroupId)) throw new Error(L('当前分组没有音符', 'The active group has no notes'));
      bytes = exportUst(project, activeGroupId);
    } else bytes = text(JSON.stringify({ ...target, recordings: [] }, null, 2));

    const saved = await bridge.saveFile(`${project.name}.${info.ext}`, [{ name: info.en, extensions: [info.ext] }], bytes);
    if (saved) {
      toast(L('已导出：', 'Exported: ') + saved);
      await bridge.showItem(saved);
    }
  } catch (e) {
    toast(L('导出失败：', 'Export failed: ') + (e as Error).message);
  }
}

export function applyVoicebank(bank: Voicebank | null): UtauBank | null {
  if (!bank) {
    setUtauBank(null);
    return null;
  }
  const entries = bank.otos.flatMap((o) => parseOto(decodeOto(o.bytes), o.folder));
  if (!entries.length) {
    setUtauBank(null);
    return null;
  }
  const loaded = new UtauBank(bank.name, entries, (file) => bridge.readVoiceSample(bank.dir, file));
  setUtauBank(loaded);
  return loaded;
}
