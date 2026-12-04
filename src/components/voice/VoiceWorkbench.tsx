import { useEffect, useState } from 'react'
import { Upload } from 'lucide-react'
import { Badge } from '@/components/common/Badge'
import { Heading } from '@/components/common/Heading'
import { sampleVoiceAnalysis } from '@/data/demo'
import { field, muted, panel } from '@/utils/styles'

export function VoiceWorkbench() {
  const [file, setFile] = useState<File>()
  const [url, setUrl] = useState('')
  const [language, setLanguage] = useState('English')

  useEffect(() => {
    if (!file) return
    const next = URL.createObjectURL(file)
    setUrl(next)
    return () => URL.revokeObjectURL(next)
  }, [file])

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <section className={`${panel} p-5`}>
        <Heading title="Voice note" description="Upload a local recording or review the sample below." />
        <label className="mt-4 grid min-h-32 cursor-pointer place-content-center justify-items-center gap-2 rounded-xl border border-dashed border-[#a7bacb] bg-[#f7fafc] p-4 text-center font-semibold text-[#08776b]">
          <Upload size={22} />
          {file?.name || 'Choose audio file'}
          <input
            className="max-w-full text-sm text-[#344054]"
            type="file"
            accept="audio/*"
            aria-label="Upload voice recording"
            onChange={(e) => setFile(e.target.files?.[0])}
          />
        </label>
        <label className="mt-4 flex items-center gap-2">
          Language{' '}
          <select
            className={field}
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {['Hindi', 'English', 'Marathi'].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        {file && url && <audio className="mt-4 w-full" controls src={url} />}
        <div
          className="mt-4 flex h-20 items-center justify-center gap-[3px] rounded-lg bg-[#eaf6f3]"
          aria-label="Illustrative sample waveform"
        >
          {Array.from({ length: 43 }, (_, i) => (
            <i
              key={i}
              className="w-[3px] rounded-full bg-[#0d9488]"
              style={{ height: `${12 + ((i * 23 + i * i * 3) % 49)}px` }}
            />
          ))}
        </div>
        <p className={`mt-3 ${muted}`}>
          Uploads play locally. Transcript and insights below are sample data, not generated from
          your audio.
        </p>
      </section>

      <section className={`${panel} p-5`}>
        <Heading title="Sample Transcript">
          <Badge tone={0}>Borrower statement · {sampleVoiceAnalysis.language}</Badge>
        </Heading>
        <p className="my-4 rounded-xl bg-[#f4f7fb] p-4 leading-relaxed">
          {sampleVoiceAnalysis.transcript}
        </p>
        <Heading title="AI-generated Interpretation">
          <Badge tone={2}>Unverified</Badge>
        </Heading>
        <dl className="my-4 grid grid-cols-2 gap-4">
          {[
            ['Reason', sampleVoiceAnalysis.reason],
            ['Sentiment', sampleVoiceAnalysis.sentiment],
            ['Payment Intent', sampleVoiceAnalysis.paymentIntent],
            ['Preferred Callback', sampleVoiceAnalysis.preferredCallback],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className={muted}>{k}</dt>
              <dd className="mt-1 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mb-3">{sampleVoiceAnalysis.summary}</p>
        <p className="rounded-lg bg-[#eaf6f3] p-3 font-semibold text-[#08685e]">
          {sampleVoiceAnalysis.suggestedAction}
        </p>
      </section>
    </div>
  )
}

