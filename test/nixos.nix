{ pkgs, ... }:
{
  nixpkgs.config.allowUnfreePredicate = pkg: (pkg.pname or "") == "n8n";
  nixpkgs.config.allowInsecurePredicate = pkg: (pkg.pname or "") == "pnpm";

  fileSystems."/" = {
    device = "/dev/disk/by-label/nixos";
    fsType = "ext4";
  };
  boot.loader.grub.devices = [ "/dev/vda" ];

  services.n8n = {
    enable = true;
    customNodes = [ (pkgs.callPackage ../package.nix { }) ];
  };
}
