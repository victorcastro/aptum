import urllib.request

for url in ("http://127.0.0.1:8000/health", "http://127.0.0.1:3000/robots.txt"):
    urllib.request.urlopen(url, timeout=4).close()
