import { Suspense, type PropsWithChildren } from 'react';
import { PageLoading } from './PageLoading';

export function RouteSuspense({ children }: PropsWithChildren): JSX.Element {
  return <Suspense fallback={<PageLoading />}>{children}</Suspense>;
}
