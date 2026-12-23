import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthApiError,
  loginAccount,
  registerAccount,
  type AccountUser,
} from './authApi'
import './AuthScreen.css'

type AuthScreenProps = {
  initialError: string
  onAuthenticated: (user: AccountUser, notice: string) => void
}

export function AuthScreen({ initialError, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      if (mode === 'register') {
        const user = await registerAccount({ username, email, password })
        onAuthenticated(user, 'Đăng ký thành công! Chào mừng bạn đến đảo.')
      } else {
        const user = await loginAccount({ email, password })
        onAuthenticated(user, '')
      }
    } catch (requestError) {
      setError(
        requestError instanceof AuthApiError
          ? requestError.message
          : 'Đã xảy ra lỗi. Vui lòng thử lại.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(nextMode: 'login' | 'register') {
    setMode(nextMode)
    setPassword('')
    setError('')
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand" aria-hidden="true">
          <span className="brand-sun" />
          <span className="brand-island" />
          <span className="brand-palm brand-palm-left">♣</span>
          <span className="brand-palm brand-palm-right">♣</span>
        </div>

        <p className="eyebrow">DAO SINH TON // SURVIVOR LOG</p>
        <h1 id="auth-title">{mode === 'login' ? 'TRO LAI DAO' : 'TAO TAI KHOAN'}</h1>
        <p className="auth-subtitle">
          {mode === 'login'
            ? 'Dang nhap de tiep tuc hanh trinh sinh ton.'
            : 'Tao tai khoan va bat dau hanh trinh cua ban.'}
        </p>

        {(error || initialError) && (
          <p className="auth-message auth-message-error" role="alert">
            {error || initialError}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label>
              Ten tai khoan
              <input
                autoComplete="username"
                maxLength={24}
                minLength={3}
                onChange={(event) => setUsername(event.target.value)}
                pattern="[A-Za-z0-9_]+"
                required
                value={username}
              />
            </label>
          )}

          <label>
            Email
            <input
              autoComplete="email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>

          <label>
            Mat khau
            <input
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              maxLength={72}
              minLength={mode === 'register' ? 10 : 1}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            {mode === 'register' && (
              <span className="field-hint">It nhat 10 ky tu; toi da 72 byte UTF-8.</span>
            )}
          </label>

          <button className="pixel-button auth-submit" disabled={isSubmitting} type="submit">
            {isSubmitting
              ? 'DANG XU LY...'
              : mode === 'login'
                ? 'DANG NHAP'
                : 'TAO TAI KHOAN'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? 'Chua co tai khoan?' : 'Da co tai khoan?'}
          <button
            className="text-button"
            disabled={isSubmitting}
            onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}
            type="button"
          >
            {mode === 'login' ? 'Dang ky' : 'Dang nhap'}
          </button>
        </p>
      </section>
    </main>
  )
}
