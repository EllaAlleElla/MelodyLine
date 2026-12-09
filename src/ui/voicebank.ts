import { bridge } from '../state/bridge';
import { applyVoicebank } from '../state/files';
import { L, toast, updateSettings } from '../state/store';

export async function pickVoicebank() {
  const picked = await bridge.pickVoicebank();
  if (!picked) return;
  const bank = applyVoicebank(picked);
  if (!bank) return toast(L('这个文件夹里没有可用的 oto.ini', 'No usable oto.ini in that folder'));
  await updateSettings({ utauDir: picked.dir });
  toast(L(`已载入声库 ${bank.name}（${bank.size} 条）`, `Loaded ${bank.name} (${bank.size} entries)`));
}
