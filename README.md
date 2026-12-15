# Gemi Sürme

Vite, JavaScript ve Three.js ile geliştirilen açık deniz gemi seyir simülasyonu. Prosedürel gemi, dalgalı deniz, adalar, fener, liman teslimat rotası, çarpışma ve gövde hasarı, hava koşulları, gece aydınlatması, radar, yakıt ve yük fiziği içerir. Model, görsel veya ses için harici dosya indirmez.

## Yerel çalıştırma

```sh
npm ci
npm run dev
```

**W / S** veya **↑ / ↓** ile ileri-geri gaz verin, **A / D** veya **← / →** ile dümen kullanın, **Space** ile acil fren yapın. **M** deniz durumunu, **N** gece/gündüz seyrini değiştirir. **R** rotayı yeniden başlatır. Limanlarda güvenli hızda ve iskeleyle hizalı biçimde yanaşarak teslimat yapın; yanaşırken yakıt ikmali otomatik gerçekleşir. Radar küçük ekranda kapalı başlar; HUD'dan açılabilir. Sürükleyerek kamerayı çevirin, tekerlekle yakınlaşıp uzaklaşın.

## Derleme ve GitHub Pages

```sh
npm run build
npm run preview
```

`main` dalına gönderilen değişiklikler GitHub Actions ile GitHub Pages'e dağıtılır. Depo ayarlarında **Pages → Build and deployment → Source** seçeneğini **GitHub Actions** olarak ayarlayın. Actions derlemesi `/gemi-surme/` temel yolunu kullanır.

## Kaynak yapısı

- `src/main.js` — sabit adımlı oyun döngüsü, görünürlük ve olay yaşam döngüsü
- `src/core/SceneManager.js` — WebGL sahnesi, ışıklar, gökyüzü ve sis
- `src/environment/` — prosedürel okyanus, adalar/limanlar ve hava-deniz durumu
- `src/entities/Ship.js` — gemi geometrisi, yük fiziği, navigasyon ışıkları ve arama projektörü
- `src/gameplay/MissionController.js` — rota, çarpışma, yakıt ikmali ve kurtarma
- `src/ui/` — Türkçe gösterge paneli ve canvas radar
- `src/audio/SoundEngine.js` — isteğe bağlı prosedürel Web Audio sesleri
