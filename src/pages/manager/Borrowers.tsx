import { useNavigate } from 'react-router-dom'
import { CaseTable } from '@/components/cases/CaseTable'
import { useRecoveryDemo } from '@/hooks/useRecoveryDemo'

export function Borrowers() {
  const navigate = useNavigate()
  const { rows } = useRecoveryDemo()

  return (
    <CaseTable
      key="Borrowers"
      title="Borrower Directory"
      rows={rows}
      open={(c) => navigate(`/manager/cases/${c.id}`)}
      mode="Borrowers"
    />
  )
}

