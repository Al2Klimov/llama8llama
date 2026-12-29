# Boots n8n with package.nix in services.n8n.customNodes and checks that n8n loaded it
{
  pkgs ? import <nixpkgs> {
    # n8n is unfree
    config.allowUnfreePredicate = pkg: (pkg.pname or "") == "n8n";
  },
}:

pkgs.testers.runNixOSTest {
  name = "n8n-nodes-llama8llama";

  nodes.machine =
    { pkgs, ... }:
    {
      virtualisation.memorySize = 4096;

      services.n8n = {
        enable = true;
        customNodes = [ (pkgs.callPackage ../package.nix { }) ];
        # The test uses plain HTTP
        environment.N8N_SECURE_COOKIE = false;
      };
    };

  testScript = ''
    import json

    machine.wait_for_unit("n8n.service")
    machine.wait_for_console_text("Editor is now accessible via")

    owner = {
        "email": "test@example.com",
        "firstName": "Test",
        "lastName": "Test",
        "password": "Test-password-1",
    }
    machine.succeed(
        "curl --fail -c /tmp/cookies -H 'Content-Type: application/json' "
        f"-d '{json.dumps(owner)}' http://localhost:5678/rest/owner/setup"
    )

    def names(kind):
        url = f"http://localhost:5678/types/{kind}.json"
        types = json.loads(machine.succeed(f"curl --fail -b /tmp/cookies {url}"))
        return [t["name"] for t in types]

    assert "CUSTOM.ollamaNative" in names("nodes"), "node not loaded"
    assert "ollamaNativeApi" in names("credentials"), "credential not loaded"
  '';
}
