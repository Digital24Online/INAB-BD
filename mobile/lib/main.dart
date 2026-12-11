import 'package:flutter/material.dart';
import 'package:webview_flutter/webview_flutter.dart';

import 'app_config.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const InabBdApp());
}

class InabBdApp extends StatelessWidget {
  const InabBdApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'INAB BD',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF123B70)),
        useMaterial3: true,
      ),
      home: const InabBdHomePage(),
    );
  }
}

class InabBdHomePage extends StatefulWidget {
  const InabBdHomePage({super.key});

  @override
  State<InabBdHomePage> createState() => _InabBdHomePageState();
}

class _InabBdHomePageState extends State<InabBdHomePage> {
  late final WebViewController _controller;
  bool _loading = true;
  String? _mainFrameError;

  @override
  void initState() {
    super.initState();
    _controller = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(const Color(0xFFF3F6FB))
      ..setNavigationDelegate(
        NavigationDelegate(
          onPageStarted: (_) {
            if (mounted) {
              setState(() {
                _loading = true;
                _mainFrameError = null;
              });
            }
          },
          onPageFinished: (_) {
            if (mounted) setState(() => _loading = false);
          },
          onWebResourceError: (error) {
            if (error.isForMainFrame == true && mounted) {
              setState(() {
                _loading = false;
                _mainFrameError = error.description;
              });
            }
          },
          onNavigationRequest: (request) {
            final uri = Uri.tryParse(request.url);
            if (uri != null && isAllowedInabNavigation(uri)) {
              return NavigationDecision.navigate;
            }
            return NavigationDecision.prevent;
          },
        ),
      )
      ..loadRequest(Uri.parse(inabBdUrl));
  }

  Future<void> _reload() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _mainFrameError = null;
    });
    await _controller.reload();
  }

  Future<bool> _handleBack() async {
    if (await _controller.canGoBack()) {
      await _controller.goBack();
      return false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (!didPop && !await _handleBack() && mounted) return;
        if (!didPop && mounted && !await _controller.canGoBack()) {
          // The platform back gesture remains on the home page.
        }
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('INAB BD'),
          actions: [
            IconButton(
              tooltip: 'Refresh',
              onPressed: _reload,
              icon: const Icon(Icons.refresh),
            ),
          ],
        ),
        body: Stack(
          children: [
            WebViewWidget(controller: _controller),
            if (_loading)
              const Align(
                alignment: Alignment.topCenter,
                child: LinearProgressIndicator(),
              ),
            if (_mainFrameError != null)
              Positioned.fill(
                child: ColoredBox(
                  color: const Color(0xFFF3F6FB),
                  child: Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.cloud_off, size: 48),
                          const SizedBox(height: 12),
                          const Text(
                            'INAB BD সংযোগ করা যায়নি',
                            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w600),
                          ),
                          const SizedBox(height: 8),
                          const Text(
                            'প্রথমবার চালু করতে ইন্টারনেট ও Firebase Hosting চালু থাকা প্রয়োজন। আগে খোলা অ্যাপের সংরক্ষিত পৃষ্ঠা অফলাইনে পাওয়া যেতে পারে।',
                            textAlign: TextAlign.center,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            _mainFrameError!,
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                          const SizedBox(height: 16),
                          FilledButton.icon(
                            onPressed: _reload,
                            icon: const Icon(Icons.refresh),
                            label: const Text('আবার চেষ্টা করুন'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}