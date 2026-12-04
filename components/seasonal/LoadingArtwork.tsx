const stages = ['SAVING MEMORIES...', 'LOADING NEW MOMENTS...', 'PREPARING 2027...', 'NEW CHAPTER UNLOCKED'];

export default function LoadingArtwork({ progress = 0 }: { progress?: number }) {
  const stage = Math.min(3, Math.floor(progress * 3 / 100));
  return <>
    <div className="s27-intro-copy" aria-hidden="true">
      <p className="s27-intro-eyebrow">NEXT CHAPTER</p>
      <div className={progress === 100 ? 's27-intro-title is-year' : 's27-intro-title'}>
        <span className="s27-intro-loading">Loading<span>...</span></span>
        <span className="s27-intro-year">2<span>0</span>27<i /></span>
      </div>
      <div className="s27-progress"><i style={{ transform: 'scaleX(' + progress / 100 + ')' }} /></div>
      <div className="s27-intro-info"><span>{stages[stage]}</span><span className="s27-intro-percent">{progress}%</span></div>
    </div>
    <p className="s27-intro-date" aria-hidden="true">31.12.2026 / 01.01.2027</p>
  </>;
}
