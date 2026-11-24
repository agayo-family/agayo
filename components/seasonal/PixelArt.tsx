// Original vector pixel art, drawn for AGAYO. No external assets or font requests.
export function GlobeArt() {
  return <svg viewBox="0 0 160 180" aria-hidden="true" shapeRendering="crispEdges">
    <path fill="#b7d8ea" d="M52 8h56v8h16v8h12v16h8v56h-8v16h-12v12H36v-12H24V96h-8V40h8V24h12V16h16z" />
    <path fill="#405e7c" d="M52 16h56v8h16v12h12v56h-8v16h-12v8H44v-8H32V92h-8V44h8V32h12V24h8z" />
    <path fill="#14263b" d="M56 24h48v8h16v12h8v44h-8v16h-16v8H56v-8H40V88h-8V48h8V36h16z" />
    <path fill="#effaff" d="M32 88h16v8h24v-8h24v8h24v8h-16v8H56v-8H40V96h-8zM42 35h8v8h-8zm-8 12h8v24h-8zm24-20h24v7H58z" />
    <path fill="#b7d8ea" d="M76 43h8v12h8v12h8v12h-8v8H68v-8H60V67h8V55h8z" />
    <path fill="#fce997" d="M76 36h8v8h-8zM76 87h8v9h-8z" />
    <path fill="#f4f8fc" d="M106 45h6v6h-6zM48 66h5v5h-5zM100 78h5v5h-5zM64 48h4v4h-4zM110 61h4v4h-4z" />
    <path fill="#557892" d="M40 124h80v8h8v24H32v-24h8z" /><path fill="#b7d8ea" d="M40 132h80v8H40z" />
    <path fill="#091321" d="M48 144h64v8H48z" /><path fill="#fce997" d="M72 144h16v8H72z" />
    <path fill="#405e7c" d="M32 156h96v8H32z" />
  </svg>;
}
const silhouettes = [
  ['M24 16h16v8h8v16h-8v8h8v24H16V48h8v-8h-8V24h8z', '#e3f4fc'],
  ['M24 16h24v8h8v32h-8v8H16V48H8V32h16z', '#8db8d4'],
  ['M28 8h8v8h8v8h8v8h-8v8h12v8H44v8h16v8H36v8h-8v-8H4v-8h16v-8H8v-8h12v-8h-8v-8h8V16h8z', '#a9d8cd'],
  ['M12 24h40v40H12zM20 8h8v8h8V8h8v8h-8v8H20z', '#fce997'],
  ['M12 8h8v8h8v8h16v-8h8V8h8v40h-8v16H20V48h-8z', '#e1c8ed'],
];
export function CharacterArt({ index }: { index: number }) {
  const [shape, color] = silhouettes[index % 5];
  return <svg viewBox="0 0 72 80" aria-hidden="true" shapeRendering="crispEdges"><path d={shape} fill={color} /><path d="M24 32h6v7h-6zm18 0h6v7h-6z" fill="#091321" /><path d="M31 44h10v4H31z" fill="#557892" />{index === 3 && <path d="M31 24h8v40h-8zM12 39h40v8H12z" fill="#b77a81" />}{index === 0 && <path d="M20 8h24v8H20zM12 16h40v6H12zM20 43h24v6H20z" fill="#b77a81" />}</svg>;
}
