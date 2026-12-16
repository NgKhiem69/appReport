// Kết nối Zalo bằng tài khoản cá nhân (thư viện không chính thức zca-js).
// Rủi ro: tài khoản có thể bị Zalo khóa, nên dùng 1 tài khoản/SIM riêng cho bot.
import fs from 'node:fs';
import path from 'node:path';
import { Zalo, ThreadType, LoginQRCallbackEventType } from 'zca-js';
import { DATA_DIR } from '../../core/config.js';

const CRED_FILE = path.join(DATA_DIR, 'zalo-session.json'); // chứa cookie đăng nhập – KHÔNG chia sẻ

const state = {
  status: 'disconnected', // disconnected | connecting | qr | scanned | connected | error
  qrImage: null, // data URL ảnh QR đăng nhập
  scannedBy: null,
  account: null, // { id, name, avatar }
  error: null,
  since: null,
};
let api = null;
let qrActions = null;
let groupsCache = null;
// Nghe tin nhắn đến (cho trợ lý AI trả lời trên Zalo). Chỉ bật khi quản trị bật "AI trả lời trên Zalo".
let listenWanted = false;
let listening = false;
let messageHandler = null;

const set = (patch) => Object.assign(state, patch, { since: new Date().toISOString() });

export const zaloStatus = () => ({ ...state, has_saved_session: fs.existsSync(CRED_FILE) });
export const isConnected = () => !!api && state.status === 'connected';

const newZalo = () => new Zalo({ selfListen: false, checkUpdate: false, logging: false });

async function afterLogin(a) {
  api = a;
  groupsCache = null;
  let account = { id: String(a.getOwnId?.() || ''), name: null, avatar: null };
  try {
    const info = await a.fetchAccountInfo();
    account = { id: account.id || String(info.profile.userId), name: info.profile.displayName || info.profile.zaloName, avatar: info.profile.avatar };
  } catch {
    /* không bắt buộc */
  }
  set({ status: 'connected', qrImage: null, scannedBy: null, account, error: null });
  console.log(`[zalo] đã kết nối: ${account.name || account.id}`);
  listening = false;
  if (listenWanted) startListener();
}

/** Đăng ký hàm xử lý tin nhắn đến (trợ lý AI) */
export const onIncomingMessage = (fn) => {
  messageHandler = fn;
};

function startListener() {
  if (!api?.listener || listening) return;
  try {
    api.listener.on('message', (m) => Promise.resolve(messageHandler?.(m)).catch((e) => console.error('[zalo] lỗi xử lý tin nhắn', e?.message || e)));
    api.listener.on('closed', (code, reason) => {
      listening = false;
      console.warn('[zalo] ngừng nghe tin nhắn:', code, reason || '', '(mở Zalo Web trên trình duyệt sẽ làm ngắt kết nối này)');
    });
    api.listener.on('error', (e) => console.error('[zalo] lỗi nghe tin nhắn', e?.message || e));
    api.listener.start();
    listening = true;
    console.log('[zalo] AI đang nghe tin nhắn để trả lời');
  } catch (e) {
    console.error('[zalo] không bật được nghe tin nhắn', e?.message || e);
  }
}

/** Bật / tắt nghe tin nhắn đến */
export function setListening(on) {
  listenWanted = !!on;
  if (!api) return;
  if (on) startListener();
  else if (listening) {
    try {
      api.listener.stop();
    } catch {
      /* bỏ qua */
    }
    listening = false;
  }
}

export const isListening = () => listening;
export const ownId = () => state.account?.id || String(api?.getOwnId?.() || '');

/** Đăng nhập lại bằng phiên đã lưu (khi khởi động server) */
export async function loginSaved() {
  if (!fs.existsSync(CRED_FILE)) return false;
  set({ status: 'connecting', error: null });
  try {
    const cred = JSON.parse(fs.readFileSync(CRED_FILE, 'utf8'));
    await afterLogin(await newZalo().login(cred));
    return true;
  } catch (e) {
    console.error('[zalo] đăng nhập bằng phiên đã lưu thất bại:', e?.message || e);
    set({ status: 'error', error: 'Phiên đăng nhập Zalo đã hết hạn, hãy quét QR lại. (' + (e?.message || e) + ')' });
    return false;
  }
}

/** Bắt đầu đăng nhập bằng QR; ảnh QR lấy qua zaloStatus().qrImage */
export function startQrLogin() {
  if (['qr', 'scanned', 'connecting'].includes(state.status)) return;
  set({ status: 'connecting', error: null, qrImage: null, scannedBy: null });
  const zalo = newZalo();
  zalo
    .loginQR({ qrPath: path.join(DATA_DIR, 'zalo-qr.png') }, (ev) => {
      switch (ev.type) {
        case LoginQRCallbackEventType.QRCodeGenerated:
          qrActions = ev.actions;
          set({ status: 'qr', qrImage: 'data:image/png;base64,' + ev.data.image.replace(/^data:image\/png;base64,/, '') });
          break;
        case LoginQRCallbackEventType.QRCodeScanned:
          set({ status: 'scanned', scannedBy: ev.data.display_name });
          break;
        case LoginQRCallbackEventType.QRCodeExpired:
          set({ status: 'error', qrImage: null, error: 'Mã QR đã hết hạn, bấm "Lấy mã QR" để thử lại.' });
          ev.actions.abort();
          break;
        case LoginQRCallbackEventType.QRCodeDeclined:
          set({ status: 'error', qrImage: null, error: 'Đăng nhập bị từ chối trên điện thoại.' });
          ev.actions.abort();
          break;
        case LoginQRCallbackEventType.GotLoginInfo:
          fs.writeFileSync(CRED_FILE, JSON.stringify({ cookie: ev.data.cookie, imei: ev.data.imei, userAgent: ev.data.userAgent }));
          break;
      }
    })
    .then((a) => a && afterLogin(a))
    .catch((e) => {
      if (state.status !== 'error') set({ status: 'error', qrImage: null, error: 'Đăng nhập QR lỗi: ' + (e?.message || e) });
    })
    .finally(() => {
      qrActions = null;
    });
}

export function cancelQr() {
  try {
    qrActions?.abort();
  } catch {
    /* bỏ qua */
  }
  if (state.status !== 'connected') set({ status: 'disconnected', qrImage: null, scannedBy: null });
}

export function logout() {
  cancelQr();
  api = null;
  groupsCache = null;
  fs.rmSync(CRED_FILE, { force: true });
  set({ status: 'disconnected', account: null, qrImage: null, error: null });
}

/** Chỉ dùng cho kiểm thử: gắn API giả thay cho Zalo thật */
export function __useFakeApiForTest(fake) {
  api = fake;
  groupsCache = null;
  set({ status: 'connected', account: { id: 'test', name: 'TEST' }, error: null });
}

function requireApi() {
  if (!isConnected()) throw new Error('Zalo chưa kết nối');
  return api;
}

/** Danh sách nhóm mà tài khoản bot đang tham gia */
export async function listGroups(force = false) {
  const a = requireApi();
  if (groupsCache && !force) return groupsCache;
  const ids = Object.keys((await a.getAllGroups()).gridVerMap || {});
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const info = await a.getGroupInfo(ids.slice(i, i + 50));
    for (const [id, g] of Object.entries(info.gridInfoMap || {})) out.push({ id, name: g.name, total: g.totalMember });
  }
  out.sort((x, y) => x.name.localeCompare(y.name, 'vi'));
  groupsCache = out;
  return out;
}

/** Gửi tin trả lời: vào nhóm (isGroup) hoặc nhắn riêng; quote = tin nhắn gốc để trích dẫn */
export async function sendText(threadId, isGroup, text, quote) {
  const a = requireApi();
  const type = isGroup ? ThreadType.Group : ThreadType.User;
  if (quote) {
    try {
      return await a.sendMessage({ msg: text, quote }, String(threadId), type);
    } catch {
      /* trích dẫn lỗi thì gửi thường */
    }
  }
  return a.sendMessage({ msg: text }, String(threadId), type);
}

/** Gửi tin vào nhóm, kèm ảnh (Buffer PNG/JPG) nếu có */
export async function sendToGroup(groupId, text, image) {
  const a = requireApi();
  const msg = { msg: text };
  if (image) msg.attachments = [image];
  try {
    return await a.sendMessage(msg, String(groupId), ThreadType.Group);
  } catch (e) {
    // Cookie hết hạn → báo lỗi rõ để quản trị quét QR lại
    if (/401|auth|login|session/i.test(String(e?.message))) set({ status: 'error', error: 'Zalo mất đăng nhập: ' + e.message });
    throw e;
  }
}
