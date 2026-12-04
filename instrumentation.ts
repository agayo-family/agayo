export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.VERCEL_ENV === 'preview') {
    const { configurePreview } = await import('./scripts/agayo-preview-environment.cjs');
    configurePreview();
  }
}
