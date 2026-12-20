#!/bin/sh
# Optional isolated toolchain/sysroot used in this session; normal installed SDKs also work.
if [ -d /tmp/sophia-cargo/bin ]; then
  export CARGO_HOME=/tmp/sophia-cargo RUSTUP_HOME=/tmp/sophia-rustup
  export PATH="/tmp/sophia-cargo/bin:$PATH"
fi
if [ -d /tmp/sophia-native/root/usr ]; then
  export PKG_CONFIG_SYSROOT_DIR=/tmp/sophia-native/root
  export PKG_CONFIG_PATH=/tmp/sophia-native/root/usr/lib/x86_64-linux-gnu/pkgconfig:/tmp/sophia-native/root/usr/share/pkgconfig
  export PATH="/tmp/sophia-native/root/usr/bin:$PATH"
  export LIBRARY_PATH="/tmp/sophia-native/root/usr/lib/x86_64-linux-gnu${LIBRARY_PATH:+:$LIBRARY_PATH}"
fi
exec "$@"
