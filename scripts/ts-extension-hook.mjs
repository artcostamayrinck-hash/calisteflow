// Resolve imports sem extensão para .ts, para rodar com node --experimental-strip-types.
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
    try {
      return await nextResolve(`${specifier}.ts`, context);
    } catch {
      // cai no resolvedor padrão
    }
  }
  return nextResolve(specifier, context);
}