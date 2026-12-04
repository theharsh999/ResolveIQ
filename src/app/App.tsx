import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/router'
import { AuthProvider } from '@/hooks/useAuth'
import { RecoveryDemoProvider } from '@/hooks/useRecoveryDemo'

export default function App() {
  return (
    <AuthProvider>
      <RecoveryDemoProvider>
        <RouterProvider router={router} />
      </RecoveryDemoProvider>
    </AuthProvider>
  )
}
