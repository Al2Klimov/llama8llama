{
  lib,
  buildNpmPackage,
  importNpmLock,
}:

let
  packageJson = lib.importJSON ./package.json;

  src = builtins.path {
    path = ./.;
    name = "source";
    filter =
      path: type:
      !builtins.elem (baseNameOf path) [
        ".git"
        "dist"
        "node_modules"
      ];
  };
in
buildNpmPackage {
  pname = packageJson.name;
  version = packageJson.version;

  inherit src;

  npmDeps = importNpmLock { npmRoot = src; };
  npmConfigHook = importNpmLock.npmConfigHook;

  # The build only needs TypeScript, so don't compile native addons of dependencies
  npmRebuildFlags = [ "--ignore-scripts" ];
  npmFlags = [ "--legacy-peer-deps" ];

  # There are no runtime dependencies, and n8n itself provides the peer dependency n8n-workflow.
  # services.n8n.customNodes expects the package in lib/node_modules/${pname}.
  installPhase = ''
    runHook preInstall

    mkdir -p $out/lib/node_modules/${packageJson.name}
    cp -r dist package.json $out/lib/node_modules/${packageJson.name}/

    runHook postInstall
  '';

  meta = {
    inherit (packageJson) description homepage;
    license = lib.licenses.mit;
  };
}
