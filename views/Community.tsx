import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from 'convex/react';
import { UserRole } from '../types';
import { getSession, sessionToken } from '../services/session';
import { convex } from '../services/convex';
import { errorMessage } from '../services/errors';
import { api } from '../convex/_generated/api';
import { Id } from '../convex/_generated/dataModel';
import {
  Briefcase, Hash, ImagePlus, Image as ImageIcon, Lock, LogIn, LogOut, Menu, MessagesSquare, Mic, Pause, Pin, Play, Plus,
  Search, Send, ShieldCheck, Square, Trash2, X,
} from 'lucide-react';
import { Avatar, Button, Dialog, EmptyState, Field, IconButton, Input, Spinner, Textarea } from '../components/ds';

interface CommunityProps { role: UserRole }
interface ChatRoom {
  _id: Id<'chatRooms'>; name: string; slug: string;
  description: string; iconColor: string; isActive: boolean;
}
interface Message {
  _id: string; _creationTime: number;
  userId: string; content: string;
  audioDuration?: number; imageUrl?: string; audioUrl?: string;
  isPinned: boolean; userName: string; userRole: string; userAvatar?: string;
}
interface Conversation {
  _id: Id<'conversations'>; otherUserId: string; otherName: string; otherRole: string;
  otherAvatar?: string; jobTitle?: string; lastMessageAt: number;
  lastMessagePreview: string; lastSenderId?: string; unread: number;
}
interface CurrentUser { id: string; name: string; avatarUrl: string }

const ROOM_COLORS = ['#7C3AED', '#2563EB', '#0891B2', '#059669', '#D97706', '#DC2626', '#DB2777', '#4B5563'];

const ROLE_LABEL: Record<string, string> = {
  EMPLOYER: 'Employer', EDUCATOR: 'Educator', LEARNER: 'Learner', ADMIN: 'Admin', MOD: 'Moderator',
};

const looksLikeId = (s: string | null): s is string => !!s && /^[a-z0-9]{20,}$/.test(s);

const timeOf = (ts: number) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const shortTime = (ts: number) => {
  const d = new Date(ts);
  return d.toDateString() === new Date().toDateString() ? timeOf(ts) : d.toLocaleDateString([], { day: 'numeric', month: 'short' });
};
const dayOf = (ts: number) => {
  const d = new Date(ts);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
};
const duration = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
const BAR_HEIGHTS = Array.from({ length: 28 }, (_, i) => 5 + Math.round(Math.abs(Math.sin(i * 1.3) * 7 + Math.cos(i * 0.6) * 5)));

const RoomTile: React.FC<{ room: Pick<ChatRoom, 'name' | 'iconColor'>; size?: number }> = ({ room, size = 40 }) => (
  <span
    aria-hidden
    className="inline-flex shrink-0 items-center justify-center"
    style={{ width: size, height: size, borderRadius: Math.round(size * 0.3), background: room.iconColor || 'var(--color-accent-solid)', color: '#FFFFFF', fontWeight: 700, fontSize: Math.round(size * 0.42) }}
  >
    {(room.name?.[0] ?? '#').toUpperCase()}
  </span>
);

const ListLabel: React.FC<{ children: React.ReactNode; count?: number }> = ({ children, count }) => (
  <h2 className="flex items-center gap-2 px-3 pb-1.5 pt-3 t-caption" style={{ fontWeight: 600 }}>
    {children}
    {typeof count === 'number' && <span className="num t-muted" style={{ fontWeight: 400 }}>{count}</span>}
  </h2>
);

const VoiceNote: React.FC<{ url: string; seconds?: number; own: boolean }> = ({ url, seconds, own }) => {
  const ref = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(seconds ?? 0);

  const toggle = () => {
    const audio = ref.current;
    if (!audio) return;
    if (playing) { audio.pause(); setPlaying(false); }
    else { audio.play(); setPlaying(true); }
  };

  const progress = total > 0 ? current / total : 0;
  return (
    <div className="flex min-w-[220px] max-w-[300px] items-center gap-3 px-3 py-2.5">
      <audio
        ref={ref}
        src={url}
        preload="metadata"
        onTimeUpdate={e => setCurrent(Math.floor(e.currentTarget.currentTime))}
        onLoadedMetadata={e => { const d = e.currentTarget.duration; if (Number.isFinite(d)) setTotal(Math.floor(d)); }}
        onEnded={e => { setPlaying(false); setCurrent(0); e.currentTarget.currentTime = 0; }}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
        style={{ background: own ? 'rgba(255,255,255,0.22)' : 'var(--color-accent-soft)', color: own ? '#FFFFFF' : 'var(--color-accent)' }}
      >
        {playing ? <Pause size={15} /> : <Play size={15} style={{ marginLeft: 2 }} />}
      </button>
      <span className="flex h-7 flex-1 items-center gap-[2px]" aria-hidden>
        {BAR_HEIGHTS.map((h, i) => {
          const played = i / BAR_HEIGHTS.length < progress;
          return (
            <span
              key={i}
              className="w-[3px] rounded-full"
              style={{ height: h, background: own ? (played ? '#FFFFFF' : 'rgba(255,255,255,0.4)') : (played ? 'var(--color-accent)' : 'var(--color-border-strong)') }}
            />
          );
        })}
      </span>
      <span className="num shrink-0 t-caption" style={{ color: own ? 'rgba(255,255,255,0.85)' : undefined }}>
        {duration(playing ? current : total)}
      </span>
    </div>
  );
};

const Community: React.FC<CommunityProps> = ({ role }) => {
  const isStaff = role === UserRole.ADMIN || role === UserRole.MOD;
  const session = getSession();

  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [activeRoom, setActiveRoomState] = useState<ChatRoom | null>(null);
  const [activeDmId, setActiveDmId] = useState<Id<'conversations'> | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const pendingWith = searchParams.get('with');
  const pendingDm = searchParams.get('dm');

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [showPinned, setShowPinned] = useState(true);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [listSearch, setListSearch] = useState('');

  const [imgFile, setImgFile] = useState<File | null>(null);
  const [imgPreview, setImgPreview] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [recording, setRecording] = useState(false);
  const [recSecs, setRecSecs] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioPreview, setAudioPreview] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newColor, setNewColor] = useState(ROOM_COLORS[0]);

  const rooms = (useQuery(api.community.listRooms) ?? []) as ChatRoom[];
  const conversations = (useQuery(api.messages.listConversations, session ? { sessionToken: session.token } : 'skip') ?? []) as Conversation[];
  const roomMessages = useQuery(api.community.listMessagesWithProfiles, activeRoom ? { roomId: activeRoom._id } : 'skip');
  const dmMessages = useQuery(api.messages.listMessages, activeDmId && session ? { sessionToken: session.token, conversationId: activeDmId } : 'skip');
  const memberIds = useQuery(api.community.getUserMemberships, session ? { sessionToken: session.token } : 'skip');
  const joined = new Set<string>((memberIds ?? []).map(String));

  const inDm = activeDmId !== null;
  const activeConvo = inDm ? conversations.find(c => c._id === activeDmId) ?? null : null;
  const messages: Message[] | undefined = inDm
    ? dmMessages?.map(m => ({ ...m, isPinned: false }))
    : (roomMessages as Message[] | undefined);

  const setActiveRoom = (room: ChatRoom | null) => { setActiveDmId(null); setActiveRoomState(room); };
  const openDm = (id: Id<'conversations'>) => { setActiveRoomState(null); setActiveDmId(id); setDrawerOpen(false); };

  const notify = (message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 4000);
  };

  useEffect(() => {
    if (!session) return;
    convex.query(api.profiles.getByUserId, { userId: session.userId }).then(p => {
      setCurrentUser({ id: session.userId, name: p?.name || session.email?.split('@')[0] || 'You', avatarUrl: p?.avatarUrl || '' });
    }).catch(() => setCurrentUser({ id: session.userId, name: session.email?.split('@')[0] || 'You', avatarUrl: '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Deep links: ?with=<userId>[&job=<jobId>] starts or reopens a direct message; ?dm=<conversationId> opens one.
  useEffect(() => {
    if (!session) return;
    if (pendingDm) {
      if (looksLikeId(pendingDm)) openDm(pendingDm as Id<'conversations'>);
      setSearchParams({}, { replace: true });
      return;
    }
    if (!pendingWith) return;
    const jobId = searchParams.get('job');
    convex.mutation(api.messages.startConversation, {
      sessionToken: session.token,
      otherUserId: pendingWith,
      jobId: looksLikeId(jobId) ? (jobId as Id<'jobs'>) : undefined,
    })
      .then(id => openDm(id))
      .catch(e => notify(errorMessage(e, 'That chat could not be opened. Try again.')))
      .finally(() => setSearchParams({}, { replace: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingWith, pendingDm]);

  // Mark a direct message as read while it is open.
  useEffect(() => {
    if (!activeDmId || !session || !dmMessages) return;
    if ((activeConvo?.unread ?? 0) > 0) {
      convex.mutation(api.messages.markRead, { sessionToken: session.token, conversationId: activeDmId }).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDmId, dmMessages?.length, activeConvo?.unread]);

  // With nothing open, start in the first room the person has joined.
  useEffect(() => {
    if (activeRoom || activeDmId || pendingWith || pendingDm || rooms.length === 0) return;
    const firstJoined = memberIds?.length ? rooms.find(r => memberIds.map(String).includes(String(r._id))) : undefined;
    setActiveRoomState(firstJoined ?? rooms[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rooms.length, memberIds]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages?.length, activeRoom?._id, activeDmId]);
  useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current); }, []);

  const joinRoom = async (room: ChatRoom) => {
    if (!currentUser) return;
    setJoiningId(String(room._id));
    try {
      await convex.mutation(api.community.joinRoom, { sessionToken: sessionToken(), roomId: room._id });
      setActiveRoom(room);
    } catch (e) {
      notify(errorMessage(e, 'You could not join this room. Try again.'));
    }
    setJoiningId(null);
  };

  const leaveRoom = async (room: ChatRoom) => {
    if (!currentUser) return;
    try { await convex.mutation(api.community.leaveRoom, { sessionToken: sessionToken(), roomId: room._id }); }
    catch (e) { notify(errorMessage(e, 'You could not leave this room. Try again.')); }
  };

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { notify('Images must be smaller than 5 MB.'); return; }
    setImgFile(file);
    const reader = new FileReader();
    reader.onload = ev => setImgPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  };
  const clearImage = () => { setImgFile(null); setImgPreview(null); };

  const startRecording = async () => {
    if (imgFile) { notify('Remove the image before recording a voice note.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      recorder.ondataavailable = e => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunksRef.current, { type: mime });
        setAudioBlob(blob);
        setAudioPreview(URL.createObjectURL(blob));
      };
      recorder.start(200);
      recorderRef.current = recorder;
      setRecording(true);
      setRecSecs(0);
      timerRef.current = setInterval(() => setRecSecs(s => s + 1), 1000);
    } catch {
      notify('FINODIV needs microphone access to record. Allow it in your browser settings.');
    }
  };

  const stopRecording = () => {
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  };

  const discardRecording = () => {
    stopRecording();
    setAudioBlob(null);
    if (audioPreview) { URL.revokeObjectURL(audioPreview); setAudioPreview(null); }
    setRecSecs(0);
  };

  const upload = async (blob: Blob) => {
    const url = await convex.mutation(api.community.generateUploadUrl, { sessionToken: sessionToken() });
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
    if (!res.ok) throw new Error('Upload failed');
    return (await res.json()).storageId as Id<'_storage'>;
  };

  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && !imgFile && !audioBlob) || !currentUser || (!activeRoom && !activeDmId) || sending) return;
    const text = input.trim();
    setInput('');
    setSending(true);
    let imageStorageId: Id<'_storage'> | undefined;
    let audioStorageId: Id<'_storage'> | undefined;
    const audioDuration = audioBlob ? recSecs : undefined;

    if (imgFile) {
      setUploadingImg(true);
      try { imageStorageId = await upload(imgFile); }
      catch { notify('The image did not upload. Try again.'); setSending(false); setUploadingImg(false); if (text) setInput(text); return; }
      setUploadingImg(false);
      clearImage();
    }

    if (audioBlob) {
      setUploadingAudio(true);
      try { audioStorageId = await upload(audioBlob); }
      catch { notify('The voice note did not upload. Try again.'); setSending(false); setUploadingAudio(false); return; }
      setUploadingAudio(false);
      setAudioBlob(null);
      if (audioPreview) { URL.revokeObjectURL(audioPreview); setAudioPreview(null); }
      setRecSecs(0);
    }

    try {
      if (activeDmId) {
        await convex.mutation(api.messages.send, {
          sessionToken: sessionToken(), conversationId: activeDmId, content: text,
          imageStorageId, audioStorageId, audioDuration,
        });
      } else if (activeRoom) {
        await convex.mutation(api.community.sendMessage, {
          sessionToken: sessionToken(), roomId: activeRoom._id, content: text,
          imageStorageId, audioStorageId, audioDuration,
        });
      }
    } catch (err) {
      if (text) setInput(text);
      notify(errorMessage(err, 'Your message was not sent. Try again.'));
    }
    setSending(false);
  };

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !currentUser) return;
    setCreating(true);
    const slug = newName.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now().toString(36);
    try {
      const roomId = await convex.mutation(api.community.createRoom, {
        sessionToken: sessionToken(), name: newName.trim(), slug, description: newDesc.trim(), iconColor: newColor,
      });
      await convex.mutation(api.community.joinRoom, { sessionToken: sessionToken(), roomId });
      setActiveRoom({ _id: roomId, name: newName.trim(), slug, description: newDesc.trim(), iconColor: newColor, isActive: true });
      setShowCreate(false);
      setNewName(''); setNewDesc(''); setNewColor(ROOM_COLORS[0]);
    } catch (err) {
      notify(errorMessage(err, 'The room was not created. Try again.'));
    }
    setCreating(false);
  };

  const isMember = inDm || (activeRoom ? joined.has(String(activeRoom._id)) : false);
  const pinned = (messages ?? []).filter(m => m.isPinned);
  const groups = (messages ?? []).reduce<Array<{ day: string; items: Message[] }>>((acc, m) => {
    const day = dayOf(m._creationTime);
    const last = acc[acc.length - 1];
    if (last?.day === day) last.items.push(m); else acc.push({ day, items: [m] });
    return acc;
  }, []);
  const q = listSearch.trim().toLowerCase();
  const filteredRooms = rooms.filter(r => r.name.toLowerCase().includes(q));
  const filteredConvos = conversations.filter(c => c.otherName.toLowerCase().includes(q) || (c.jobTitle ?? '').toLowerCase().includes(q));
  const unreadElsewhere = conversations.reduce((n, c) => n + (c._id === activeDmId ? 0 : c.unread), 0);
  const chatTitle = inDm ? (activeConvo?.otherName ?? 'Direct message') : activeRoom?.name ?? '';
  const canSend = (input.trim().length > 0 || !!imgFile || !!audioBlob) && !sending;
  const hasChat = !!activeRoom || inDm;

  const chatList = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-4 pb-3 pt-5">
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>Chats</h1>
        {currentUser && <IconButton icon={Plus} label="Create a room" outline onClick={() => setShowCreate(true)} />}
      </div>
      <div className="px-4 pb-1">
        <label htmlFor="chat-search" className="visually-hidden">Search chats</label>
        <Input id="chat-search" icon={Search} value={listSearch} onChange={e => setListSearch(e.target.value)} placeholder="Search people and rooms" style={{ height: 40 }} />
      </div>
      <nav aria-label="Chats" className="custom-scrollbar flex-1 overflow-y-auto px-2 pb-3">
        <ListLabel count={conversations.length}>Direct messages</ListLabel>
        {filteredConvos.length === 0 && (
          <p className="px-3 pb-2 t-small t-muted">
            {q ? 'No one matches that search.' : 'No direct messages yet. Message an employer from Jobs, or anyone from their profile.'}
          </p>
        )}
        {filteredConvos.map(convo => {
          const active = activeDmId === convo._id;
          const unread = convo.unread > 0 && !active;
          return (
            <button
              key={convo._id}
              type="button"
              onClick={() => openDm(convo._id)}
              aria-current={active ? 'true' : undefined}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              style={{ borderRadius: 'var(--radius-md)', background: active ? 'var(--color-accent-soft)' : 'transparent', transition: 'background-color 0.15s' }}
            >
              <Avatar name={convo.otherName} src={convo.otherAvatar} size={40} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate" style={{ fontWeight: unread ? 700 : 600, fontSize: 14.5, color: active ? 'var(--color-accent-ink)' : 'var(--color-text-primary)' }}>{convo.otherName}</span>
                  <span className="shrink-0 t-caption">{shortTime(convo.lastMessageAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate t-caption" style={unread ? { color: 'var(--color-text-primary)', fontWeight: 600 } : undefined}>
                    {convo.lastMessagePreview
                      ? `${convo.lastSenderId === session?.userId ? 'You: ' : ''}${convo.lastMessagePreview}`
                      : convo.jobTitle ? `About ${convo.jobTitle}` : 'No messages yet'}
                  </span>
                  {unread && <span className="ui-count" aria-label={`${convo.unread} unread`}>{convo.unread > 99 ? '99+' : convo.unread}</span>}
                </span>
              </span>
            </button>
          );
        })}

        <ListLabel count={rooms.length}>Rooms</ListLabel>
        {filteredRooms.length === 0 && (
          <p className="px-3 py-2 t-small t-muted">{q ? 'No rooms match that search.' : 'No rooms yet. Create the first one.'}</p>
        )}
        {filteredRooms.map(room => {
          const active = activeRoom?._id === room._id;
          const member = joined.has(String(room._id));
          return (
            <button
              key={String(room._id)}
              type="button"
              onClick={() => { setActiveRoom(room); setDrawerOpen(false); }}
              aria-current={active ? 'true' : undefined}
              className="flex w-full items-center gap-3 px-3 py-2.5 text-left"
              style={{ borderRadius: 'var(--radius-md)', background: active ? 'var(--color-accent-soft)' : 'transparent', transition: 'background-color 0.15s' }}
            >
              <RoomTile room={room} />
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="truncate" style={{ fontWeight: 600, fontSize: 14.5, color: active ? 'var(--color-accent-ink)' : 'var(--color-text-primary)' }}>{room.name}</span>
                  {member && <span className="shrink-0 t-caption" style={{ color: 'var(--color-success)' }}>Joined</span>}
                </span>
                {room.description && <span className="block truncate t-caption">{room.description}</span>}
              </span>
            </button>
          );
        })}
      </nav>
      {currentUser && (
        <div className="flex items-center gap-3 px-4 py-3" style={{ borderTop: '1px solid var(--color-border)' }}>
          <Avatar name={currentUser.name} src={currentUser.avatarUrl || null} size={34} />
          <p className="min-w-0 flex-1 truncate t-small" style={{ fontWeight: 600 }}>{currentUser.name}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="relative flex h-full min-h-0" style={{ background: 'var(--color-bg-primary)' }}>
      {toast && (
        <div role="alert" className="ui-swap fixed bottom-24 left-1/2 z-[120] flex -translate-x-1/2 items-center gap-3 px-4 py-3 t-small md:bottom-8" style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-text-primary)', color: 'var(--color-bg-primary)', boxShadow: 'var(--shadow-lg)', maxWidth: 'calc(100vw - 32px)' }}>
          {toast}
          <button type="button" onClick={() => setToast(null)} aria-label="Dismiss" className="opacity-70"><X size={16} /></button>
        </div>
      )}

      <aside className="hidden w-[300px] shrink-0 md:block" style={{ background: 'var(--color-bg-card)', borderRight: '1px solid var(--color-border)' }}>
        {chatList}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-[90] flex md:hidden" role="dialog" aria-modal="true" aria-label="Chats">
          <div className="h-full w-[86%] max-w-[320px]" style={{ background: 'var(--color-bg-card)', boxShadow: 'var(--shadow-lg)' }}>{chatList}</div>
          <button type="button" aria-label="Close chats" className="flex-1" style={{ background: 'var(--color-overlay)' }} onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <section className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 px-3 sm:px-5" style={{ background: 'var(--color-bg-card)', borderBottom: '1px solid var(--color-border)' }}>
          <span className="relative inline-flex md:hidden">
            <IconButton icon={Menu} label={unreadElsewhere ? `Show chats, ${unreadElsewhere} unread` : 'Show chats'} onClick={() => setDrawerOpen(true)} />
            {unreadElsewhere > 0 && <span className="ui-count-dot" style={{ top: 7, right: 7 }} aria-hidden />}
          </span>
          {inDm ? (
            <Link
              to={activeConvo ? `/profile/${activeConvo.otherUserId}` : '/community'}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-lg"
              style={{ color: 'inherit', textDecoration: 'none' }}
            >
              <Avatar name={chatTitle} src={activeConvo?.otherAvatar} size={38} />
              <span className="min-w-0">
                <span className="block truncate" style={{ fontFamily: 'var(--font-sans)', fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>{chatTitle}</span>
                <span className="flex items-center gap-1.5 truncate t-caption">
                  {activeConvo?.jobTitle
                    ? <><Briefcase size={12} aria-hidden className="shrink-0" /> <span className="truncate">{activeConvo.jobTitle}</span></>
                    : ROLE_LABEL[activeConvo?.otherRole ?? ''] ?? 'Direct message'}
                </span>
              </span>
            </Link>
          ) : activeRoom ? (
            <>
              <RoomTile room={activeRoom} size={38} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate" style={{ fontFamily: 'var(--font-sans)', fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em' }}>{activeRoom.name}</h2>
                {activeRoom.description && <p className="truncate t-caption">{activeRoom.description}</p>}
              </div>
              {pinned.length > 0 && (
                <Button size="sm" variant="ghost" icon={Pin} onClick={() => setShowPinned(v => !v)} aria-pressed={showPinned}>
                  <span className="num">{pinned.length}</span><span className="visually-hidden"> pinned messages</span>
                </Button>
              )}
              {currentUser && (isMember
                ? <Button size="sm" variant="ghost" icon={LogOut} onClick={() => leaveRoom(activeRoom)}><span className="hidden sm:inline">Leave</span></Button>
                : <Button size="sm" icon={LogIn} loading={joiningId === String(activeRoom._id)} onClick={() => joinRoom(activeRoom)}>Join</Button>)}
            </>
          ) : (
            <p style={{ fontWeight: 600 }}>Chats</p>
          )}
        </header>

        {!inDm && showPinned && pinned.length > 0 && (
          <div className="flex shrink-0 items-center gap-3 px-4 py-2 sm:px-6" style={{ background: 'var(--color-accent-soft)', borderBottom: '1px solid var(--color-border)' }}>
            <Pin size={14} aria-hidden style={{ color: 'var(--color-accent)' }} />
            <div className="flex min-w-0 flex-1 gap-5 overflow-hidden">
              {pinned.map(p => (
                <span key={p._id} className="inline-flex max-w-[260px] items-center gap-1.5 truncate t-small" style={{ color: 'var(--color-accent-ink)', fontWeight: 500 }}>
                  {p.content || (p.audioUrl ? <><Mic size={13} aria-hidden /> Voice note</> : p.imageUrl ? <><ImageIcon size={13} aria-hidden /> Image</> : 'Message')}
                </span>
              ))}
            </div>
            <IconButton icon={X} label="Hide pinned messages" onClick={() => setShowPinned(false)} style={{ width: 32, height: 32 }} />
          </div>
        )}

        {!hasChat ? (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={MessagesSquare}
              title={rooms.length || conversations.length ? 'Pick a chat to start messaging' : 'No chats yet'}
              description={rooms.length || conversations.length
                ? 'Open a direct message or a room from the list, or create your own room.'
                : 'Create the first room and invite other learners in.'}
              action={currentUser ? <Button icon={Plus} onClick={() => setShowCreate(true)}>Create a room</Button> : undefined}
            />
          </div>
        ) : (
          <>
            <div className="custom-scrollbar flex-1 overflow-y-auto px-3 py-4 sm:px-6">
              {messages === undefined ? (
                <div className="flex justify-center pt-16"><Spinner label="Loading messages" /></div>
              ) : messages.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center t-muted">
                  {inDm ? <Avatar name={chatTitle} src={activeConvo?.otherAvatar} size={56} /> : <Hash size={32} aria-hidden />}
                  <p className="mt-2" style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{inDm ? `Start your conversation with ${chatTitle}` : 'No messages yet'}</p>
                  <p className="t-small">{inDm ? 'Only the two of you can see these messages.' : `Start the conversation in ${chatTitle}.`}</p>
                </div>
              ) : (
                groups.map(({ day, items }) => (
                  <div key={day}>
                    <div className="my-5 flex justify-center">
                      <span className="px-3 py-1 t-caption" style={{ borderRadius: 999, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)' }}>{day}</span>
                    </div>
                    <ul className="flex flex-col gap-1">
                      {items.map((msg, i) => {
                        const own = msg.userId === currentUser?.id;
                        const staff = msg.userRole === 'ADMIN' || msg.userRole === 'MOD';
                        const prev = i > 0 ? items[i - 1] : null;
                        const clustered = !!prev && prev.userId === msg.userId && msg._creationTime - prev._creationTime < 120000;
                        return (
                          <li key={msg._id} className={`group flex items-end gap-2.5 ${own ? 'flex-row-reverse' : ''} ${clustered ? '' : 'mt-3'}`}>
                            {!own && (
                              <span className="w-8 shrink-0">
                                {!clustered && <Avatar name={msg.userName} src={msg.userAvatar || null} size={32} />}
                              </span>
                            )}
                            <div className={`flex max-w-[78%] flex-col sm:max-w-[68%] ${own ? 'items-end' : 'items-start'}`}>
                              {!clustered && (
                                <div className={`mb-1 flex items-center gap-2 px-1 ${own ? 'flex-row-reverse' : ''}`}>
                                  <span className="t-small" style={{ fontWeight: 600 }}>{own ? 'You' : msg.userName}</span>
                                  {staff && !inDm && <span className="inline-flex items-center gap-1 t-caption" style={{ color: 'var(--color-accent-ink)', fontWeight: 600 }}><ShieldCheck size={12} aria-hidden /> Staff</span>}
                                  <span className="t-caption">{timeOf(msg._creationTime)}</span>
                                </div>
                              )}
                              <div className="relative">
                                <div
                                  className="overflow-hidden"
                                  style={{
                                    borderRadius: own ? '18px 18px 6px 18px' : '18px 18px 18px 6px',
                                    background: own ? 'var(--color-accent-solid)' : 'var(--color-bg-card)',
                                    border: own ? '1px solid transparent' : '1px solid var(--color-border)',
                                    color: own ? '#FFFFFF' : 'var(--color-text-primary)',
                                    outline: msg.isPinned ? '2px solid var(--color-accent)' : 'none',
                                    outlineOffset: 2,
                                  }}
                                >
                                  {msg.content && (
                                    <p className="px-3.5 py-2.5" style={{ fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{msg.content}</p>
                                  )}
                                  {msg.imageUrl && (
                                    <a href={msg.imageUrl} target="_blank" rel="noopener noreferrer" className="block">
                                      <img src={msg.imageUrl} alt={`Image from ${own ? 'you' : msg.userName}`} loading="lazy" className="block max-h-72 w-full max-w-[320px] object-cover" />
                                    </a>
                                  )}
                                  {msg.audioUrl && <VoiceNote url={msg.audioUrl} seconds={msg.audioDuration} own={own} />}
                                </div>
                                {isStaff && !inDm && (
                                  <div
                                    className={`absolute top-1 flex gap-1 p-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 ${own ? 'right-full mr-2' : 'left-full ml-2'}`}
                                    style={{ borderRadius: 'var(--radius-md)', background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', boxShadow: 'var(--shadow-md)' }}
                                  >
                                    <IconButton
                                      icon={Pin}
                                      label={msg.isPinned ? 'Unpin message' : 'Pin message'}
                                      style={{ width: 30, height: 30, color: msg.isPinned ? 'var(--color-accent)' : undefined }}
                                      onClick={() => convex.mutation(api.community.pinMessage, { sessionToken: sessionToken(), messageId: msg._id as Id<'communityMessages'>, isPinned: !msg.isPinned })
                                        .catch(e => notify(errorMessage(e, 'The message was not pinned. Try again.')))}
                                    />
                                    <IconButton
                                      icon={Trash2}
                                      label="Delete message"
                                      style={{ width: 30, height: 30 }}
                                      onClick={() => convex.mutation(api.community.deleteMessage, { sessionToken: sessionToken(), messageId: msg._id as Id<'communityMessages'> })
                                        .catch(e => notify(errorMessage(e, 'The message was not deleted. Try again.')))}
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))
              )}
              <div ref={endRef} />
            </div>

            <div className="shrink-0 px-3 pb-3 pt-2 sm:px-6 sm:pb-5" style={{ background: 'var(--color-bg-primary)' }}>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickImage} />

              {imgPreview && (
                <div className="mb-2 inline-block">
                  <div className="relative">
                    <img src={imgPreview} alt="Image to send" className="h-20 w-auto object-cover" style={{ borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }} />
                    <button type="button" onClick={clearImage} aria-label="Remove image" className="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full" style={{ background: 'var(--color-text-primary)', color: 'var(--color-bg-primary)' }}>
                      <X size={13} />
                    </button>
                    {uploadingImg && <span className="absolute inset-0 flex items-center justify-center" style={{ borderRadius: 'var(--radius-md)', background: 'rgba(0,0,0,0.45)' }}><Spinner label="Uploading image" /></span>}
                  </div>
                </div>
              )}

              {audioPreview && !recording && (
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex-1" style={{ borderRadius: 'var(--radius-lg)', background: 'var(--color-bg-card)', border: '1px solid var(--color-border)' }}>
                    <VoiceNote url={audioPreview} seconds={recSecs} own={false} />
                  </div>
                  <IconButton icon={Trash2} label="Discard voice note" outline onClick={discardRecording} />
                </div>
              )}

              {!currentUser ? (
                <p className="py-2 text-center t-small t-muted">Log in to take part in the chats.</p>
              ) : !isMember && activeRoom ? (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" style={{ borderRadius: 'var(--radius-lg)', background: 'var(--color-bg-card)', border: '1px solid var(--color-border)' }}>
                  <span className="inline-flex items-center gap-2 t-small"><Lock size={16} aria-hidden style={{ color: 'var(--color-accent)' }} /> Join {activeRoom.name} to send messages</span>
                  <Button size="sm" icon={LogIn} loading={joiningId === String(activeRoom._id)} onClick={() => joinRoom(activeRoom)}>Join room</Button>
                </div>
              ) : recording ? (
                <div className="flex items-center gap-3 px-4 py-2.5" style={{ borderRadius: 'var(--radius-lg)', background: 'var(--color-danger-soft)', border: '1px solid var(--color-border)' }}>
                  <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full" style={{ background: 'var(--color-danger)' }} aria-hidden />
                  <span className="t-small" style={{ fontWeight: 600, color: 'var(--color-danger)' }}>Recording</span>
                  <span className="num t-small t-secondary">{duration(recSecs)}</span>
                  <span className="flex-1" />
                  <Button size="sm" variant="ghost" onClick={discardRecording}>Cancel</Button>
                  <Button size="sm" variant="danger" icon={Square} onClick={stopRecording}>Stop</Button>
                </div>
              ) : (
                <form onSubmit={send} className="flex items-center gap-1.5 py-1.5 pl-1.5 pr-1.5" style={{ borderRadius: 'var(--radius-lg)', background: 'var(--color-bg-card)', border: '1px solid var(--color-border-strong)' }}>
                  <IconButton icon={ImagePlus} label="Attach an image" onClick={() => fileRef.current?.click()} disabled={!!audioBlob || sending} />
                  <label htmlFor="chat-input" className="visually-hidden">Message {chatTitle}</label>
                  <input
                    id="chat-input"
                    type="text"
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    placeholder={audioBlob ? 'Add a caption (optional)' : `Message ${chatTitle}`}
                    disabled={sending}
                    autoComplete="off"
                    maxLength={4000}
                    className="min-w-0 flex-1 bg-transparent px-1.5 py-2 outline-none"
                    style={{ fontSize: 15, color: 'var(--color-text-primary)' }}
                  />
                  {!audioBlob && <IconButton icon={Mic} label="Record a voice note" onClick={startRecording} disabled={!!imgFile || sending} />}
                  <Button type="submit" size="sm" disabled={!canSend} loading={uploadingImg || uploadingAudio} aria-label="Send message" className="!px-3">
                    {!(uploadingImg || uploadingAudio) && <Send size={16} aria-hidden />}
                  </Button>
                </form>
              )}
            </div>
          </>
        )}
      </section>

      <Dialog
        open={showCreate && !!currentUser}
        onClose={() => setShowCreate(false)}
        title="Create a room"
        description="Rooms are public. Anyone on FINODIV can find and join them."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>Cancel</Button>
            <Button type="submit" form="create-room" loading={creating} disabled={!newName.trim()}>Create room</Button>
          </>
        }
      >
        <form id="create-room" onSubmit={createRoom} className="flex flex-col gap-5">
          <Field label="Room name" htmlFor="room-name">
            <Input id="room-name" value={newName} onChange={e => setNewName(e.target.value)} placeholder="Solidity study group" maxLength={60} />
          </Field>
          <Field label="What is it about?" htmlFor="room-desc" optional>
            <Textarea id="room-desc" rows={2} value={newDesc} onChange={e => setNewDesc(e.target.value)} style={{ minHeight: 80 }} />
          </Field>
          <fieldset>
            <legend className="ui-label">Colour</legend>
            <div className="flex flex-wrap items-center gap-2">
              {ROOM_COLORS.map(color => (
                <label key={color} className="cursor-pointer">
                  <input type="radio" name="room-color" value={color} checked={newColor === color} onChange={() => setNewColor(color)} className="peer visually-hidden" />
                  <span
                    aria-hidden
                    className="block h-8 w-8 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4"
                    style={{ borderRadius: 10, background: color, outlineColor: 'var(--color-accent)', boxShadow: newColor === color ? '0 0 0 2px var(--color-bg-card), 0 0 0 4px var(--color-text-primary)' : 'none' }}
                  />
                  <span className="visually-hidden">{color}</span>
                </label>
              ))}
              <span className="ml-3 inline-flex items-center gap-2 t-small t-muted">
                <RoomTile room={{ name: newName || '#', iconColor: newColor }} size={32} /> Preview
              </span>
            </div>
          </fieldset>
        </form>
      </Dialog>
    </div>
  );
};

export default Community;
