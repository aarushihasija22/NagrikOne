'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, MessageSquare, Smartphone, ExternalLink, X } from 'lucide-react';

interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  issue_id?: string | null;
  is_read: boolean;
  created_at: string;
}

interface SandboxLog {
  id: string;
  timestamp: string;
  channel: 'sms' | 'whatsapp';
  recipient: string;
  event: string;
  title: string;
  body: string;
  status: string;
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const [isSandboxOpen, setIsSandboxOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [sandboxLogs, setSandboxLogs] = useState<SandboxLog[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = async () => {
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {}
  };

  const fetchSandboxLogs = async () => {
    try {
      const res = await fetch('/api/notifications/sandbox-logs');
      if (res.ok) {
        const data = await res.json();
        setSandboxLogs(data.logs || []);
      }
    } catch {}
  };

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000); // 15s poll
    return () => clearInterval(interval);
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const markAsRead = async (id: string) => {
    try {
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch {}
  };

  const markAllAsRead = async () => {
    try {
      setLoading(true);
      await fetch('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      {/* Bell Button */}
      <button
        onClick={() => {
          setIsOpen(!isOpen);
          if (!isOpen) fetchNotifications();
        }}
        className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-full transition-colors focus:outline-hidden focus:ring-2 focus:ring-blue-500"
        aria-label="View notifications"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold text-white bg-red-600 rounded-full border-2 border-white shadow-xs">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notifications Popover Dropdown */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-slate-800">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-blue-100 text-blue-800 rounded-full">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  onClick={markAllAsRead}
                  disabled={loading}
                  className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1 font-medium transition-colors"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
              <button
                onClick={() => {
                  fetchSandboxLogs();
                  setIsSandboxOpen(true);
                  setIsOpen(false);
                }}
                title="Open Sandbox SMS & WhatsApp Dev Log"
                className="text-xs text-slate-500 hover:text-slate-800 p-1 rounded-sm hover:bg-slate-200/60 transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {notifications.length === 0 ? (
              <div className="py-8 px-4 text-center text-slate-500 text-sm">
                No notifications yet.
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 hover:bg-slate-50 transition-colors relative ${
                    !item.is_read ? 'bg-blue-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        {!item.is_read && (
                          <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />
                        )}
                        <h4 className="text-xs font-semibold text-slate-900 leading-snug">
                          {item.title}
                        </h4>
                      </div>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {item.message}
                      </p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-[10px] text-slate-400">
                          {new Date(item.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {item.issue_id && (
                          <Link
                            href={`/issues/${item.issue_id}`}
                            onClick={() => {
                              markAsRead(item.id);
                              setIsOpen(false);
                            }}
                            className="text-[11px] font-medium text-blue-600 hover:text-blue-800 flex items-center gap-1"
                          >
                            View issue <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                    {!item.is_read && (
                      <button
                        onClick={() => markAsRead(item.id)}
                        className="text-slate-400 hover:text-slate-600 p-1 rounded-sm"
                        title="Mark as read"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer */}
          <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
            <span className="text-[10px] text-slate-500">Live Supabase Sync</span>
            <button
              onClick={() => {
                fetchSandboxLogs();
                setIsSandboxOpen(true);
                setIsOpen(false);
              }}
              className="text-[11px] text-blue-600 hover:underline flex items-center gap-1 font-medium"
            >
              <Smartphone className="w-3 h-3" /> SMS / WhatsApp Sandbox
            </button>
          </div>
        </div>
      )}

      {/* Dev Sandbox SMS & WhatsApp Modal */}
      {isSandboxOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
            {/* Modal Header */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="font-semibold text-sm">SMS & WhatsApp Sandbox Dev Logs</h3>
                  <p className="text-[11px] text-slate-300">
                    SMS & WhatsApp mock sandbox • Live outgoing alerts
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsSandboxOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 flex-1 overflow-y-auto space-y-3 bg-slate-50 font-mono text-xs">
              {sandboxLogs.length === 0 ? (
                <div className="text-center py-12 text-slate-500 font-sans">
                  No sandbox messages recorded yet. Trigger an issue report, resolution, or status update to simulate outgoing alerts.
                </div>
              ) : (
                sandboxLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-3 bg-white rounded-lg border border-slate-200 shadow-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            log.channel === 'whatsapp'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {log.channel === 'whatsapp' ? '💬 WhatsApp' : '📱 SMS'}
                        </span>
                        <span className="text-[11px] text-slate-600 font-sans">
                          To: <strong className="text-slate-900">{log.recipient}</strong>
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-sans">
                        {new Date(log.timestamp).toLocaleTimeString()}
                      </span>
                    </div>

                    <div className="bg-slate-50 p-2.5 rounded-md border border-slate-100 text-slate-800 whitespace-pre-wrap font-sans text-xs">
                      {log.body}
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-500 font-sans">
                      <span>Event: <strong className="capitalize">{log.event}</strong></span>
                      <span className="text-emerald-600 font-semibold flex items-center gap-1">
                        ● Delivered (Sandbox)
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between">
              <button
                onClick={async () => {
                  await fetch('/api/notifications/sandbox-logs', { method: 'DELETE' });
                  setSandboxLogs([]);
                }}
                className="text-xs text-rose-600 hover:text-rose-800 font-medium font-sans"
              >
                Clear Sandbox Logs
              </button>
              <button
                onClick={() => setIsSandboxOpen(false)}
                className="px-4 py-1.5 text-xs font-semibold bg-[#1E3A8A] text-white rounded-md hover:bg-blue-700 font-sans"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
