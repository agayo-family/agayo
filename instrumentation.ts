export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.VERCEL === '1') {
    const { configurePreview } = await import('./scripts/agayo-preview-environment.cjs');
    configurePreview();
  }
}
