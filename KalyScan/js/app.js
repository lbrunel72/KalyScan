// JavaScript de KalyScan
let videoStream = null;
    let scanInterval = null;

    // Navigation entre onglets
    function switchTab(tab) {
      ['scan', 'history', 'about'].forEach(t => {
        document.getElementById(`view-${t}`).classList.add('hidden');
        const btn = document.getElementById(`tab-${t}`);
        btn.classList.remove('text-emerald-600', 'font-bold');
        btn.classList.add('text-slate-400', 'font-medium');
      });
      document.getElementById(`view-${tab}`).classList.remove('hidden');
      const activeBtn = document.getElementById(`tab-${tab}`);
      activeBtn.classList.remove('text-slate-400', 'font-medium');
      activeBtn.classList.add('text-emerald-600', 'font-bold');

      if (tab === 'history') renderHistory();
    }

    // Démarrage de la caméra et détection native de code-barres
    async function startCamera() {
      const video = document.getElementById('camera-video');
      const placeholder = document.getElementById('camera-placeholder');
      const overlay = document.getElementById('scan-overlay');
      const status = document.getElementById('camera-status');

      try {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        video.srcObject = videoStream;
        await video.play();

        video.classList.remove('hidden');
        placeholder.classList.add('hidden');
        overlay.classList.remove('hidden');
        status.classList.remove('hidden');

        if ('BarcodeDetector' in window) {
          status.textContent = "Placez un code-barres dans le cadre...";
          const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a'] });
          scanInterval = setInterval(async () => {
            try {
              const barcodes = await detector.detect(video);
              if (barcodes.length > 0) {
                const code = barcodes[0].rawValue;
                stopCamera();
                document.getElementById('barcode-input').value = code;
                fetchProduct(code);
              }
            } catch (e) {}
          }, 500);
        } else {
          status.textContent = "Caméra active (détection auto non supportée sur ce navigateur : utilisez la saisie manuelle).";
        }
      } catch (err) {
        status.classList.remove('hidden');
        status.textContent = "Impossible d'accéder à la caméra (autorisation refusée ou connexion non HTTPS).";
      }
    }

    function stopCamera() {
      if (scanInterval) clearInterval(scanInterval);
      if (videoStream) {
        videoStream.getTracks().forEach(track => track.stop());
        videoStream = null;
      }
      document.getElementById('camera-video').classList.add('hidden');
      document.getElementById('scan-overlay').classList.add('hidden');
      document.getElementById('camera-placeholder').classList.remove('hidden');
      document.getElementById('camera-status').classList.add('hidden');
    }

    function handleManualSearch() {
      const code = document.getElementById('barcode-input').value.trim();
      if (code) fetchProduct(code);
    }

    // Appel API Open Food Facts
    async function fetchProduct(barcode) {
      const loader = document.getElementById('loader');
      const card = document.getElementById('product-card');
      const errorBox = document.getElementById('error-box');

      loader.classList.remove('hidden');
      card.classList.add('hidden');
      errorBox.classList.add('hidden');

      try {
        const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${barcode}.json`);
        const data = await res.json();

        loader.classList.add('hidden');

        if (data.status !== 1 || !data.product) {
          errorBox.textContent = `Produit introuvable pour le code-barres ${barcode}. Vérifiez les chiffres ou essayez un autre article.`;
          errorBox.classList.remove('hidden');
          return;
        }

        displayProduct(data.product, barcode);
        saveToHistory(data.product, barcode);
      } catch (err) {
        loader.classList.add('hidden');
        errorBox.textContent = "Erreur de connexion à la base de données Open Food Facts.";
        errorBox.classList.remove('hidden');
      }
    }

    function displayProduct(p, barcode) {
      document.getElementById('prod-img').src = p.image_front_small_url || 'https://via.placeholder.com/100?text=Produit';
      document.getElementById('prod-brand').textContent = p.brands || 'Marque non précisée';
      document.getElementById('prod-name').textContent = p.product_name_fr || p.product_name || 'Produit sans nom';
      document.getElementById('prod-qty').textContent = `${p.quantity || ''} • Code : ${barcode}`;

      // Couleurs Nutri-Score
      const nutriColors = { a: 'bg-emerald-600', b: 'bg-lime-500', c: 'bg-yellow-400 text-slate-900', d: 'bg-orange-500', e: 'bg-red-600' };
      const nutri = (p.nutriscore_grade || '?').toLowerCase();
      const badgeNutri = document.getElementById('badge-nutri');
      badgeNutri.textContent = nutri.toUpperCase();
      badgeNutri.className = `inline-block px-3 py-1 rounded-lg font-black text-white text-sm ${nutriColors[nutri] || 'bg-slate-400'}`;

      // Couleurs NOVA
      const novaColors = { 1: 'bg-emerald-600', 2: 'bg-lime-500', 3: 'bg-orange-500', 4: 'bg-red-600' };
      const nova = p.nova_group || '?';
      const badgeNova = document.getElementById('badge-nova');
      badgeNova.textContent = nova;
      badgeNova.className = `inline-block px-3 py-1 rounded-lg font-black text-white text-sm ${novaColors[nova] || 'bg-slate-400'}`;

      // Couleurs Eco-Score
      const eco = (p.ecoscore_grade || '?').toLowerCase();
      const badgeEco = document.getElementById('badge-eco');
      badgeEco.textContent = eco.toUpperCase();
      badgeEco.className = `inline-block px-3 py-1 rounded-lg font-black text-white text-sm ${nutriColors[eco] || 'bg-slate-400'}`;

      // Nutriments
      const n = p.nutriments || {};
      const rows = [
        { label: 'Énergie', val: n['energy-kcal_100g'] ? `${Math.round(n['energy-kcal_100g'])} kcal` : 'N/A', icon: '⚡' },
        { label: 'Matières grasses', val: n.fat_100g !== undefined ? `${n.fat_100g} g` : 'N/A', icon: '💧' },
        { label: 'dont acides gras saturés', val: n['saturated-fat_100g'] !== undefined ? `${n['saturated-fat_100g']} g` : 'N/A', icon: '🧈' },
        { label: 'Sucres', val: n.sugars_100g !== undefined ? `${n.sugars_100g} g` : 'N/A', icon: '🍬' },
        { label: 'Fibres', val: n.fiber_100g !== undefined ? `${n.fiber_100g} g` : 'N/A', icon: '🌾' },
        { label: 'Protéines', val: n.proteins_100g !== undefined ? `${n.proteins_100g} g` : 'N/A', icon: '💪' },
        { label: 'Sel', val: n.salt_100g !== undefined ? `${n.salt_100g} g` : 'N/A', icon: '🧂' }
      ];

      document.getElementById('nutrients-list').innerHTML = rows.map(r => `
        <div class="flex justify-between py-2">
          <span class="text-slate-600">${r.icon} ${r.label}</span>
          <span class="font-bold text-slate-900">${r.val}</span>
        </div>
      `).join('');

      document.getElementById('prod-ingredients').textContent =
        p.ingredients_text_fr || p.ingredients_text || 'Liste des ingrédients non renseignée.';

      document.getElementById('product-card').classList.remove('hidden');
    }

    // Sauvegarde locale (LocalStorage)
    function saveToHistory(p, barcode) {
      let history = JSON.parse(localStorage.getItem('kalyscan_history') || '[]');
      history = history.filter(item => item.barcode !== barcode);
      history.unshift({
        barcode,
        name: p.product_name_fr || p.product_name || 'Produit',
        brand: p.brands || '',
        nutri: (p.nutriscore_grade || '?').toUpperCase(),
        img: p.image_front_small_url || ''
      });
      localStorage.setItem('kalyscan_history', JSON.stringify(history.slice(0, 20)));
    }

    function renderHistory() {
      const history = JSON.parse(localStorage.getItem('kalyscan_history') || '[]');
      const container = document.getElementById('history-list');
      if (history.length === 0) {
        container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">Aucun produit scanné pour le moment.</p>';
        return;
      }
      container.innerHTML = history.map(item => `
        <div onclick="switchTab('scan'); fetchProduct('${item.barcode}')" class="flex items-center gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer hover:border-emerald-400">
          <img src="${item.img || 'https://via.placeholder.com/50'}" class="w-12 h-12 object-contain bg-white rounded-lg p-1" />
          <div class="flex-1 min-w-0">
            <div class="font-bold text-xs truncate">${item.name}</div>
            <div class="text-[11px] text-slate-400 truncate">${item.brand}</div>
          </div>
          <span class="px-2.5 py-1 rounded-lg bg-slate-800 text-white font-black text-xs">Nutri ${item.nutri}</span>
        </div>
      `).join('');
    }

    function clearHistory() {
      localStorage.removeItem('kalyscan_history');
      renderHistory();
    }
