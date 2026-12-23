import type { Application } from 'express'

export function configureTrustProxy(
  app: Application,
  nodeEnv = process.env.NODE_ENV,
) {
  const trustedProxyHops = nodeEnv === 'production' ? 1 : false
  app.set('trust proxy', trustedProxyHops)
}
