import { useEffect } from 'react';
import toast from 'react-hot-toast';

/**
 * Lớp “chống F12 / DevTools” ở mức trình duyệt — chỉ gây khó cho người dùng phổ thông.
 * Không thể chặn tuyệt đối (menu, extension, máy khác, tắt JS… vẫn mở được DevTools).
 * Mã client không thể “mã hóa” thật sự: trình duyệt vẫn phải tải JS để chạy.
 */
function isSecurityEnabled(): boolean {
  const v = import.meta.env.VITE_CLIENT_SECURITY;
  if (v === 'false' || v === '0') return false;
  if (v === 'force') return true;
  return import.meta.env.PROD;
}

function blockContextMenu(): boolean {
  return import.meta.env.VITE_BLOCK_CONTEXT_MENU === 'true';
}

function shouldBlockShortcut(e: KeyboardEvent): boolean {
  if (e.key === 'F12') return true;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) return false;
  const k = e.key.toUpperCase();
  if (e.shiftKey && ['I', 'J', 'C', 'K'].includes(k)) return true;
  if (k === 'U') return true;
  return false;
}

let lastToast = 0;
function notifyBlocked() {
  const now = Date.now();
  if (now - lastToast < 2500) return;
  lastToast = now;
  toast('Thao tác này không được hỗ trợ.', { icon: '🔒', duration: 2200 });
}

/**
 * Gắn một lần ở root app (sau Toaster) khi bật VITE_CLIENT_SECURITY hoặc build production.
 */
export function ClientSecurityLayer() {
  useEffect(() => {
    if (!isSecurityEnabled()) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (!shouldBlockShortcut(e)) return;
      e.preventDefault();
      e.stopPropagation();
      notifyBlocked();
    };

    const onContextMenu = (e: MouseEvent) => {
      if (!blockContextMenu()) return;
      e.preventDefault();
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('contextmenu', onContextMenu, true);
    };
  }, []);

  return null;
}
