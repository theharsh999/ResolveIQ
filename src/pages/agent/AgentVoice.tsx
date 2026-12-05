import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { AlertCircle, AudioLines, CheckCircle2, Info, Play, RefreshCw, Upload } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { api } from '@/services/api'
import type { AgentVoiceNotesData, VoiceNoteRecord } from '@/types/api'
import { formatCaseLabel, formatDateTime } from '@/utils/caseFormat'
import { button, field, muted, panel, primary } from '@/utils/styles'

const ALLOWED_MIME_TYPES = [
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/m4a',
]

export function AgentVoice() {
  const [data, setData] = useState<AgentVoiceNotesData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedCaseId, setSelectedCaseId] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [languageHint, setLanguageHint] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadFeedback, setUploadFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const [analysisFeedback, setAnalysisFeedback] = useState<Record<string, string>>({})
  const [playbackUrls, setPlaybackUrls] = useState<Record<string, string>>({})
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null)

  const loadVoice = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.agents.myVoiceNotes()
      setData(res.data)
      if (!selectedCaseId && res.data.cases.length > 0) {
        setSelectedCaseId(res.data.cases[0].id)
      }
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Failed to load voice notes')
    } finally {
      setLoading(false)
    }
  }, [selectedCaseId])

  useEffect(() => {
    void loadVoice()
  }, [loadVoice])

  const handleUpload = async (e: FormEvent) => {
    e.preventDefault()
    if (uploading || !selectedCaseId || !selectedFile) return

    const mimeType = selectedFile.type || 'audio/webm'
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      setUploadFeedback({
        ok: false,
        text: `Unsupported MIME type (${mimeType}). Supported: WAV, MP3, WebM, OGG, M4A/MP4.`,
      })
      return
    }
    if (selectedFile.size > 15 * 1024 * 1024) {
      setUploadFeedback({ ok: false, text: 'Audio file must be 15 MB or smaller.' })
      return
    }

    setUploading(true)
    setUploadFeedback(null)
    try {
      const initRes = await api.voice.createUploadUrl({
        case_id: selectedCaseId,
        mime_type: mimeType,
        file_size_bytes: selectedFile.size,
        file_name: selectedFile.name,
        language: languageHint || undefined,
      })

      const signedUrl = initRes.data.upload?.signedUrl
      if (!signedUrl) {
        setUploadFeedback({
          ok: false,
          text: 'Metadata was registered, but Supabase Storage did not return a signed upload URL.',
        })
        await loadVoice()
        return
      }

      const putRes = await fetch(signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: selectedFile,
      })
      if (!putRes.ok) {
        throw new Error(`Storage upload failed (${putRes.status}). Verify the 'voice-notes' bucket exists.`)
      }

      setSelectedFile(null)
      setUploadFeedback({
        ok: true,
        text: 'Audio uploaded to Supabase Storage with analysis_status = pending.',
      })
      await loadVoice()
    } catch (err) {
      setUploadFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Voice upload failed',
      })
    } finally {
      setUploading(false)
    }
  }

  const handleCheckAnalyze = async (note: VoiceNoteRecord) => {
    setBusyNoteId(note.id)
    try {
      const res = await api.voice.analyze(note.id)
      setAnalysisFeedback((prev) => ({
        ...prev,
        [note.id]: `${res.data.status}: ${res.data.message}`,
      }))
    } catch (err) {
      setAnalysisFeedback((prev) => ({
        ...prev,
        [note.id]: err instanceof Error ? err.message : 'Unable to check analysis status',
      }))
    } finally {
      setBusyNoteId(null)
    }
  }

  const handleLoadPlayback = async (noteId: string) => {
    setBusyNoteId(noteId)
    try {
      const res = await api.voice.getById(noteId)
      if (res.data.playbackUrl) {
        setPlaybackUrls((prev) => ({ ...prev, [noteId]: res.data.playbackUrl! }))
      } else {
        setAnalysisFeedback((prev) => ({
          ...prev,
          [noteId]: 'Audio file is unavailable in storage bucket.',
        }))
      }
    } catch (err) {
      setAnalysisFeedback((prev) => ({
        ...prev,
        [noteId]: err instanceof Error ? err.message : 'Unable to load playback URL',
      }))
    } finally {
      setBusyNoteId(null)
    }
  }

  if (loading) {
    return <div className={`${panel} h-64 animate-pulse p-5`} />
  }

  if (error || !data) {
    return (
      <section className={`${panel} space-y-4 p-5`}>
        <div role="alert" className="flex items-center gap-2 text-[#a32840]">
          <AlertCircle size={18} />
          <span className="font-semibold">{error || 'Failed to load voice intelligence'}</span>
        </div>
        <button className={button} onClick={() => void loadVoice()}>
          <RefreshCw size={15} /> Retry
        </button>
      </section>
    )
  }

  const caseMap = new Map(data.cases.map((c) => [c.id, c]))

  return (
    <div className="space-y-5">
      <section className={`${panel} p-5`}>
        <Heading title="Speech & Multilingual Intelligence Status">
          <button className={button} onClick={() => void loadVoice()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </Heading>
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#f5dfa6] bg-[#fffcf2] p-3 text-xs text-[#69440a]">
          <Info size={16} className="mt-0.5 shrink-0" />
          <span>{data.message}</span>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`${panel} p-5`}>
          <Heading
            title="Upload Call / Voice Note"
            description="Links an audio recording to an assigned case via signed Storage upload URL."
          />
          {data.cases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No assigned cases available to attach voice notes.</p>
          ) : (
            <form className="mt-4 space-y-3" onSubmit={handleUpload}>
              {uploadFeedback && (
                <div
                  role="alert"
                  className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                    uploadFeedback.ok
                      ? 'border-[#a8d8ca] bg-[#eaf6f3] text-[#08685e]'
                      : 'border-[#f3c2c9] bg-[#fce9ea] text-[#a32840]'
                  }`}
                >
                  {uploadFeedback.ok ? (
                    <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle size={15} className="mt-0.5 shrink-0" />
                  )}
                  <span>{uploadFeedback.text}</span>
                </div>
              )}

              <label className="grid gap-1 font-semibold text-[#344054]">
                Assigned Case
                <select
                  className={field}
                  value={selectedCaseId}
                  disabled={uploading}
                  onChange={(e) => setSelectedCaseId(e.target.value)}
                >
                  {data.cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.case_reference} · {c.borrowers?.full_name || 'Borrower'} (
                      {c.borrowers?.preferred_language || 'Unknown'})
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 font-semibold text-[#344054]">
                Language Tag (Optional)
                <input
                  className={field}
                  placeholder="e.g. Hindi, Marathi, English"
                  value={languageHint}
                  disabled={uploading}
                  onChange={(e) => setLanguageHint(e.target.value)}
                />
              </label>

              <label className="grid gap-1 font-semibold text-[#344054]">
                Audio File (WAV, MP3, WebM, OGG, M4A · max 15 MB)
                <input
                  type="file"
                  accept="audio/*"
                  className={`${field} h-auto py-2`}
                  disabled={uploading}
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className={primary}
                  disabled={uploading || !selectedFile || !selectedCaseId}
                >
                  <Upload size={15} /> {uploading ? 'Uploading...' : 'Upload Voice Note'}
                </button>
              </div>
            </form>
          )}
        </section>

        <section className={`${panel} p-5`}>
          <Heading
            title="Borrower Language Directory"
            description="Stored language preferences across your assigned cases."
          />
          {data.cases.length === 0 ? (
            <p className={`mt-4 ${muted}`}>No assigned cases found.</p>
          ) : (
            <div className="mt-4 divide-y divide-[#edf0f4]">
              {data.cases.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                  <div>
                    <p className="font-semibold text-[#172033]">
                      {c.borrowers?.full_name || 'Borrower'}
                    </p>
                    <p className={`text-xs ${muted}`}>{c.case_reference}</p>
                  </div>
                  <Badge tone={0}>{c.borrowers?.preferred_language || 'Unspecified'}</Badge>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className={`${panel} p-5`}>
        <Heading
          title={`Stored Voice Notes (${data.notes.length})`}
          description="Transcriptions, extracted reasons, and sentiment appear only when present in the database."
        />
        {data.notes.length === 0 ? (
          <p className={`mt-4 ${muted}`}>No voice notes linked to your assigned cases yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {data.notes.map((note) => {
              const linkedCase = caseMap.get(note.case_id)
              return (
                <div key={note.id} className="rounded-lg border border-[#edf0f4] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AudioLines size={16} className="text-[#08776b]" />
                      <span className="font-semibold text-[#172033]">
                        {linkedCase?.case_reference || note.case_id} ·{' '}
                        {linkedCase?.borrowers?.full_name || 'Borrower'}
                      </span>
                      <Badge tone={note.analysis_status === 'completed' ? 0 : 2}>
                        {formatCaseLabel(note.analysis_status)}
                      </Badge>
                      {note.language_detected && <Badge tone={1}>{note.language_detected}</Badge>}
                    </div>
                    <span className={`text-xs ${muted}`}>{formatDateTime(note.created_at)}</span>
                  </div>

                  {note.transcription ? (
                    <p className="rounded bg-[#f8fafc] p-3 text-sm text-[#172033]">
                      “{note.transcription}”
                    </p>
                  ) : (
                    <p className={`text-xs ${muted}`}>
                      No transcription available yet (analysis status: {note.analysis_status}).
                    </p>
                  )}

                  {(note.extracted_reason || note.sentiment || note.classification_confidence !== null) && (
                    <div className={`flex flex-wrap gap-3 text-xs ${muted}`}>
                      {note.extracted_reason && <span>Reason: {note.extracted_reason}</span>}
                      {note.sentiment && <span>Sentiment: {note.sentiment}</span>}
                      {note.classification_confidence !== null && (
                        <span>
                          Stored Confidence: {(Number(note.classification_confidence) * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      className={button}
                      disabled={busyNoteId === note.id}
                      onClick={() => void handleLoadPlayback(note.id)}
                    >
                      <Play size={14} /> Load Audio URL
                    </button>
                    <button
                      className={button}
                      disabled={busyNoteId === note.id}
                      onClick={() => void handleCheckAnalyze(note)}
                    >
                      Check AI Analysis Status
                    </button>
                  </div>

                  {playbackUrls[note.id] && (
                    <audio controls className="mt-2 w-full" src={playbackUrls[note.id]} />
                  )}

                  {analysisFeedback[note.id] && (
                    <p className={`text-xs font-medium ${muted}`}>{analysisFeedback[note.id]}</p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}

