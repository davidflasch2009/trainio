{
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";

  outputs = { nixpkgs, ... }:
    let
      forAll = f: nixpkgs.lib.genAttrs [ "x86_64-linux" "aarch64-linux" "aarch64-darwin" ] (s: f (import nixpkgs {
        system = s;
        config = { allowUnfree = true; android_sdk.accept_license = true; };
      }));
    in
    {
      devShells = forAll (pkgs:
        let
          default = pkgs.mkShell {
            packages = [ pkgs.nodejs_24 pkgs.pnpm_12 pkgs.jdk25_headless ];
            pnpm_config_manage_package_manager_versions = "false";
          };
          abi = if pkgs.stdenv.hostPlatform.isAarch64 then "arm64-v8a" else "x86_64";
          image = "system-images;android-36;google_apis;${abi}";
          sdk = (pkgs.androidenv.composeAndroidPackages {
            platformVersions = [ "36" "37" ];
            buildToolsVersions = [ "36.0.0" "37.0.0" ];
            includeNDK = true;
            ndkVersions = [ "27.1.12297006" ];
            cmakeVersions = [ "3.22.1" ];
            includeEmulator = true;
            includeSystemImages = true;
            systemImageTypes = [ "google_apis" ];
            abiVersions = [ abi ];
          }).androidsdk;
        in
        {
          inherit default;
          android = pkgs.mkShell {
            inputsFrom = [ default ];
            packages = [ sdk pkgs.jdk17 ];
            inherit (default) pnpm_config_manage_package_manager_versions;
            ANDROID_HOME = "${sdk}/libexec/android-sdk";
            ANDROID_SDK_ROOT = "${sdk}/libexec/android-sdk";
            shellHook = ''
              avdmanager list avd -c | grep -qx trainio ||
                echo no | avdmanager create avd -n trainio -k "${image}" -d pixel_8 >/dev/null
            '';
          };
        });
    };
}
