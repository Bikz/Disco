import { ConvexProvider, ConvexReactClient } from 'convex/react';
import type { ReactNode } from 'react';
import { createContext, useContext } from 'react';

import {
  type DiscoCloudRuntime,
  resolveDiscoCloudRuntime,
} from '../../core/convex-runtime';

const DiscoCloudRuntimeContext = createContext<DiscoCloudRuntime>(
  resolveDiscoCloudRuntime({}),
);

let convexClient: ConvexReactClient | null = null;
let convexClientUrl: string | undefined;

export function DiscoCloudProvider({ children }: { children: ReactNode }) {
  const runtime = resolveDiscoCloudRuntime(import.meta.env);

  if (!runtime.convexUrl) {
    return (
      <DiscoCloudRuntimeContext.Provider value={runtime}>
        {children}
      </DiscoCloudRuntimeContext.Provider>
    );
  }

  if (!convexClient || convexClientUrl !== runtime.convexUrl) {
    convexClient = new ConvexReactClient(runtime.convexUrl);
    convexClientUrl = runtime.convexUrl;
  }

  return (
    <DiscoCloudRuntimeContext.Provider value={runtime}>
      <ConvexProvider client={convexClient}>{children}</ConvexProvider>
    </DiscoCloudRuntimeContext.Provider>
  );
}

export function useDiscoCloudRuntime() {
  return useContext(DiscoCloudRuntimeContext);
}
