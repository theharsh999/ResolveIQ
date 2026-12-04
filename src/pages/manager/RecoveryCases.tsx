import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'

export function RecoveryCases() {
  const navigate = useNavigate()
  const { rows } = useRecoveryDemo()

  return (
    <CaseTable
      key="Recovery Cases"
      title="Recovery Cases"
      rows={rows}
      open={(c) => navigate(`/manager/cases/${c.id}`)}
      mode="Recovery Cases"
    />
  )
}

