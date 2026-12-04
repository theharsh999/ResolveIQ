import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/router'
import { RecoveryDemoProvider } from '@/hooks/useRecoveryDemo'

export default function App() {
  return (
    <RecoveryDemoProvider>
      <RouterProvider router={router} />
    </RecoveryDemoProvider>
  )
}

