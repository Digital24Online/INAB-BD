import 'package:flutter_test/flutter_test.dart';
import 'package:inab_bd/app_config.dart';

void main() {
  test('INAB BD default web app URL uses HTTPS', () {
    expect(Uri.parse(inabBdUrl).scheme, 'https');
    expect(Uri.parse(inabBdUrl).host, 'inab-bd.web.app');
  });

  test('navigation only allows trusted INAB BD HTTPS hosts', () {
    expect(isAllowedInabNavigation(Uri.parse('https://inab-bd.web.app/')), isTrue);
    expect(isAllowedInabNavigation(Uri.parse('https://inab-bd.firebaseapp.com/')), isTrue);
    expect(isAllowedInabNavigation(Uri.parse('http://inab-bd.web.app/')), isFalse);
    expect(isAllowedInabNavigation(Uri.parse('https://evil.example/')), isFalse);
    expect(isAllowedInabNavigation(Uri.parse('https://evil.firebaseapp.com/')), isFalse);
  });
}