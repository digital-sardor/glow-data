import type { useRouter } from "next/navigation";

// Do not reach into next/dist. Bind to the installed router's option type and
// fail typecheck if its supported string values change. Default AUTO fetches
// only the layout on dynamic routes, which is not enough for the directory.
type Options=NonNullable<Parameters<ReturnType<typeof useRouter>["prefetch"]>[1]>;
const full="full" satisfies `${Options["kind"]}`;
export function prepareRoute(router:ReturnType<typeof useRouter>,url:string,invalidate:()=>void){
  if(process.env.NEXT_PUBLIC_DISABLE_PREPARATION==="1"){invalidate();return}
  router.prefetch(url,{kind:full as Options["kind"],onInvalidate:invalidate});
}
