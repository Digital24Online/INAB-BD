const inabBdUrl = String.fromEnvironment(
  'INAB_BD_URL',
  defaultValue: 'https://inab-bd.web.app',
);

bool isAllowedInabNavigation(Uri uri) {
  if (uri.scheme != 'https') return false;
  final host = uri.host.toLowerCase();
  return host == 'inab-bd.web.app' ||
      host == 'inab-bd.firebaseapp.com' ||
      host.endsWith('.firebaseapp.com');
}