'use client';

import { useState, useEffect, useCallback } from 'react';
import { UserPlus, X, Shield, Mail } from 'lucide-react';
import { addCollaborator, removeCollaborator, getCollaborators, Collaborator } from '@/lib/db';

interface CollaboratorManagerProps {
  tournamentId: string;
  isOwner: boolean;
}

export default function CollaboratorManager({ tournamentId, isOwner }: CollaboratorManagerProps) {
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadCollaborators = useCallback(async () => {
    try {
      const data = await getCollaborators(tournamentId);
      setCollaborators(data);
    } catch (e) {
      console.error(e);
    }
  }, [tournamentId]);

  useEffect(() => {
    loadCollaborators();
  }, [loadCollaborators]);

  const handleAdd = async () => {
    if (!email.trim()) return;
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await addCollaborator(tournamentId, email.trim());
      setSuccess(`Đã thêm ${email.trim()} làm cộng tác viên`);
      setEmail('');
      await loadCollaborators();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (collab: Collaborator) => {
    if (!confirm(`Xoá ${collab.user_email} khỏi danh sách cộng tác viên?`)) return;
    try {
      await removeCollaborator(collab.id);
      await loadCollaborators();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="max-w-3xl mx-auto">
    <div className="bg-slate-800/50 border border-white/5 rounded-2xl p-6 backdrop-blur-sm">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 flex items-center justify-center">
          <Shield className="w-5 h-5 text-emerald-400" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-white">Cộng tác viên</h3>
          <p className="text-xs text-slate-500">Thêm người có thể cập nhật tỉ số (tối đa 5)</p>
        </div>
        <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-slate-700/50 text-slate-400">
          {collaborators.length}/5
        </span>
      </div>

      {/* Add collaborator — owner only */}
      {isOwner && collaborators.length < 5 && (
        <div className="flex gap-2 mb-4">
          <div className="relative flex-1">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              placeholder="Nhập email người cộng tác..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-900/50 border border-white/10 rounded-xl text-white placeholder-slate-500 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 outline-none transition-all text-sm"
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={loading || !email.trim()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 transition-all text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? 'Đang thêm...' : 'Thêm'}
          </button>
        </div>
      )}

      {/* Error & Success messages */}
      {error && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-3 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs">
          {success}
        </div>
      )}

      {/* Collaborator list */}
      {collaborators.length === 0 ? (
        <p className="text-xs text-slate-600 text-center py-3">Chưa có cộng tác viên nào</p>
      ) : (
        <div className="space-y-2">
          {collaborators.map(collab => (
            <div
              key={collab.id}
              className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900/30 border border-white/5"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                  <span className="text-emerald-400 text-xs font-bold">
                    {collab.user_email.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-white">{collab.user_email}</p>
                  <p className="text-xs text-slate-500">Cộng tác viên</p>
                </div>
              </div>
              {isOwner && (
                <button
                  onClick={() => handleRemove(collab)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 transition-all"
                  title="Xoá cộng tác viên"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}
