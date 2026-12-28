// Warm the route on intent without delaying navigation or requiring a hover.
export function prepareAuth() {
  void import("../../pages/AuthPage").catch(() => {});
}
