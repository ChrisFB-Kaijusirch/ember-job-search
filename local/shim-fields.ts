// Standalone replacement for "@hatch/space-sdk/fields".
//
// Inside Muse, `actionFields` is a build-time macro that reads the
// action request schemas and stamps maxLength / min / max / required
// onto each input. Outside Muse there is no macro, so the local build
// rewrites the import to this module: a runtime proxy that returns a
// plain `name` attribute for every action field. The form still works
// identically — the server validates everything anyway (see server.ts).

type FieldProps = { name: string };

export function actionFields<TActions>(): TActions {
  return new Proxy(
    {},
    {
      get(_target, action) {
        if (typeof action !== "string") return undefined;
        return new Proxy(
          {},
          {
            get(_inner, field) {
              if (typeof field !== "string") return undefined;
              const props: FieldProps = { name: field };
              return props;
            },
          },
        );
      },
    },
  ) as TActions;
}
