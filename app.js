document.addEventListener('DOMContentLoaded', () => {
    // Current year in footer
    const yearEl = document.getElementById('current-year');
    if (yearEl) yearEl.textContent = new Date().getFullYear();

    // Theme Toggle Logic
    const themeToggle = document.getElementById('theme-toggle');
    const moonIcon = document.getElementById('moon-icon');
    const sunIcon = document.getElementById('sun-icon');
    
    const savedTheme = localStorage.getItem('theme');

    
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        if (moonIcon) moonIcon.style.display = 'none';
        if (sunIcon) sunIcon.style.display = 'block';
    } else {
        document.documentElement.removeAttribute('data-theme');
        if (moonIcon) moonIcon.style.display = 'block';
        if (sunIcon) sunIcon.style.display = 'none';
    }

    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            const currentTheme = document.documentElement.getAttribute('data-theme');
            if (currentTheme === 'dark') {
                document.documentElement.removeAttribute('data-theme');
                localStorage.setItem('theme', 'light');
                if (moonIcon) moonIcon.style.display = 'block';
                if (sunIcon) sunIcon.style.display = 'none';
            } else {
                document.documentElement.setAttribute('data-theme', 'dark');
                localStorage.setItem('theme', 'dark');
                if (moonIcon) moonIcon.style.display = 'none';
                if (sunIcon) sunIcon.style.display = 'block';
            }
        });
    }

    // Active RSS Sources
    const RSS_SOURCES = [
        { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', class: 'bbc' },
        { name: 'CNN', url: 'https://rss.cnn.com/rss/edition_world.rss', class: 'cnn' },
        { name: 'El Mundo', url: 'https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml', class: 'el-mundo' },
        { name: 'NYT', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', class: 'nyt' },
        { name: 'Al Jazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', class: 'al-jazeera' },
        { name: 'DW', url: 'https://rss.dw.com/xml/rss-en-all', class: 'dw' }
    ];

    let allNewsItems = [];
    let currentFilter = 'all';

    const grid = document.getElementById('news-grid');
    const statusMessage = document.getElementById('status-message');
    const filterBtns = document.querySelectorAll('.filter-btn');

    // Dual-proxy Fallback Fetch Function
    async function fetchSingleFeed(source) {
        let xmlText = '';

        // 1. Try Primary Proxy: corsproxy.io
        try {
            const res = await fetch(`https://corsproxy.io/?${encodeURIComponent(source.url)}`);
            if (res.ok) xmlText = await res.text();
        } catch (e) {
            console.warn(`Primary proxy failed for ${source.name}, attempting fallback...`);
        }

        // 2. Try Fallback Proxy: allorigins.win
        if (!xmlText) {
            try {
                const res = await fetch(`https://api.allorigins.win/get?url=${encodeURIComponent(source.url)}`);
                if (res.ok) {
                    const data = await res.json();
                    xmlText = data.contents || '';
                }
            } catch (e) {
                console.error(`Both proxies failed for ${source.name}:`, e);
                return [];
            }
        }

        if (!xmlText) return [];

        try {
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlText, "text/xml");
            
            // Query both RSS <item> and Atom <entry> tags
            let items = xmlDoc.querySelectorAll("item");
            if (items.length === 0) items = xmlDoc.querySelectorAll("entry");

            const parsedItems = [];
            items.forEach((item, index) => {
                if (index >= 12) return;

                const title = item.querySelector("title")?.textContent || '';
                const linkEl = item.querySelector("link");
                const link = linkEl?.getAttribute("href") || linkEl?.textContent || '#';
                
                const pubDateStr = item.querySelector("pubDate")?.textContent || item.querySelector("published")?.textContent || item.querySelector("updated")?.textContent || '';
                let description = item.querySelector("description")?.textContent || item.querySelector("summary")?.textContent || '';

                let imageUrl = '';
                const mediaContent = item.getElementsByTagName("media:content")[0] || item.getElementsByTagName("media:thumbnail")[0];
                if (mediaContent && mediaContent.getAttribute("url")) {
                    imageUrl = mediaContent.getAttribute("url");
                } else if (description.includes('<img')) {
                    const imgMatch = description.match(/<img[^>]+src="([^">]+)"/);
                    if (imgMatch) imageUrl = imgMatch[1];
                }

                if (title) {
                    parsedItems.push({
                        title,
                        link,
                        description,
                        pubDate: pubDateStr ? new Date(pubDateStr) : new Date(),
                        sourceName: source.name,
                        sourceClass: source.class,
                        imageUrl
                    });
                }
            });

            return parsedItems;
        } catch (err) {
            console.error(`Failed to parse XML for ${source.name}:`, err);
            return [];
        }
    }

    // Fetch All
    async function fetchNews() {
        try {
            if (statusMessage) {
                statusMessage.style.display = 'block';
                statusMessage.innerHTML = '<p>Loading latest news...</p>';
            }

            const fetchPromises = RSS_SOURCES.map(source => fetchSingleFeed(source));
            const results = await Promise.all(fetchPromises);

            allNewsItems = results.flat().sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

            if (allNewsItems.length === 0) {
                if (statusMessage) statusMessage.innerHTML = '<p>Unable to load news at this time. Please try again later.</p>';
            } else {
                if (statusMessage) statusMessage.style.display = 'none';
                applyCurrentFilter();
            }

        } catch (error) {
            console.error('Error fetching news:', error);
            if (statusMessage) statusMessage.innerHTML = '<p>An error occurred while loading news.</p>';
        }
    }

    // Render Cards
    function renderNews(items) {
        if (!grid) return;
        grid.innerHTML = '';

        if (items.length === 0) {
            grid.innerHTML = '<p style="grid-column: 1/-1; text-align: center; color: var(--text-secondary);">No news found for this source.</p>';
            return;
        }

        items.forEach(item => {
            try {
                const card = document.createElement('a');
                card.className = 'news-card';
                card.href = item.link;
                card.target = '_blank';
                card.rel = 'noopener noreferrer';

                let cleanDesc = item.description.replace(/<[^>]*>?/gm, '').trim();
                if (cleanDesc.length > 140) {
                    cleanDesc = cleanDesc.substring(0, 140) + '...';
                }

                const dateObj = new Date(item.pubDate);
                const timeAgo = getTimeAgo(dateObj);

                let imageHtml = item.imageUrl 
                    ? `<img src="${item.imageUrl}" alt="News image" class="card-img" loading="lazy" onerror="this.parentElement.innerHTML='<div class=\\'no-image-placeholder\\'>${item.sourceName}</div>'">`
                    : `<div class="no-image-placeholder">${item.sourceName}</div>`;

                card.innerHTML = `
                    <div class="card-img-wrapper">
                        ${imageHtml}
                    </div>
                    <div class="card-content">
                        <div class="card-meta">
                            <span class="source-tag ${item.sourceClass || 'default'}">${item.sourceName}</span>
                            <span class="pub-date" title="${isNaN(dateObj.getTime()) ? '' : dateObj.toLocaleString()}">${timeAgo}</span>
                        </div>
                        <h2 class="card-title">${item.title || 'Untitled'}</h2>
                        <p class="card-desc">${cleanDesc || 'Click to read full story.'}</p>
                        <div class="card-footer">Read article ↗</div>
                    </div>
                `;

                grid.appendChild(card);
            } catch (err) {
                console.error('Failed to render a news item:', err);
            }
        });
    }

    function getTimeAgo(date) {
        if (isNaN(date.getTime())) return "Recently";
        const seconds = Math.floor((new Date() - date) / 1000);

        if (seconds < 60) return "Just now";
        let interval = seconds / 3600;
        if (interval < 1) return Math.floor(seconds / 60) + " mins ago";
        if (interval < 24) return Math.floor(interval) + " hours ago";
        return Math.floor(interval / 24) + " days ago";
    }

    function applyCurrentFilter() {
        if (currentFilter === 'all') {
            renderNews(allNewsItems);
        } else {
            const filtered = allNewsItems.filter(item => item.sourceName === currentFilter || item.sourceClass === currentFilter);
            renderNews(filtered);
        }
    }

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');

            const source = btn.getAttribute('data-source');
            currentFilter = source;
            applyCurrentFilter();

            const wrapper = document.querySelector('.content-wrapper');
            if (wrapper) {
                window.scrollTo({
                    top: wrapper.offsetTop - 100,
                    behavior: 'smooth'
                });
            }
        });
   
    });

    fetchNews();
    setInterval(fetchNews, 180000);
});
