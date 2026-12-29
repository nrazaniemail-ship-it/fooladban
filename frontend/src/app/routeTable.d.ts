export {};
declare global {
  interface Window {
    FooladkarRouteTable?: ReadonlyArray<{
      id: string;
      path: string;
      layer: string;
      title: string;
      primary?: boolean;
      view: string;
    }>;
  }
}
