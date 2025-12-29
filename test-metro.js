try {
  require('metro');
  console.log('Metro loaded successfully');
} catch (e) {
  console.error('Metro failed to load:', e);
}

try {
  require('metro-cache-key');
  console.log('Metro-cache-key loaded successfully');
} catch (e) {
  console.error('Metro-cache-key failed to load:', e);
}

