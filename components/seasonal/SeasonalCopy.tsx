'use client';
import { createContext, useContext, type ReactNode } from 'react';
export const SeasonalContext = createContext({ active: false, afterNewYear: false });
export default function SeasonalCopy({ children, winter, january }: { children: ReactNode; winter: ReactNode; january?: ReactNode }) {
  const season = useContext(SeasonalContext);
  return <>{season.active ? season.afterNewYear && january ? january : winter : children}</>;
}
