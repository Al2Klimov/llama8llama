{ pkgs, ... }:
{
  nixpkgs.config.allowUnfreePredicate = pkg: (pkg.pname or "") == "n8n";

  services.n8n = {
    enable = true;
    customNodes = [ (pkgs.callPackage ../package.nix { }) ];
  };
}
