(() => {
  const main = document.querySelector('main');
  const allBooks = document.getElementById('all');
  let library;
  const lang = () => document.documentElement.lang;
  const t = (nb, en) => lang() === 'en' ? en : nb;

  function el(tag, cls, ...children) {
    const element = document.createElement(tag);
    if (cls) element.className = cls;
    element.append(...children);
    return element;
  }

  function link(url, label, cls) {
    const a = el('a', cls, label);
    a.href = url;
    return a;
  }

  function files(book) {
    const base = book.file;
    const suffix = t('.nb', '');
    return {
      cover: base + suffix + '.jpg',
      screen: '../' + base + suffix + '.pdf',
      inside: base + suffix + '.pdf',
      wrap: base + '-cover' + suffix + '.pdf'
    };
  }

  function cover(book) {
    const image = el('img');
    image.alt = '';
    image.src = files(book).cover;
    return el('div', 'cover', image);
  }

  function pageCount(book) {
    const n = book.pages.length;
    return n + (n === 1 ? t(' side', ' page') : t(' sider', ' pages'));
  }

  function printLinks(book) {
    const {inside, wrap} = files(book);
    const row = el('div', 'print', el('span', '', t('Til trykk', 'For print')));
    for (const [file, label] of [[inside, t('Innmat', 'Interior')], [wrap, t('Omslag', 'Cover')]]) {
      const a = link(file, label);
      a.download = file;
      a.setAttribute('aria-label', label + ' · ' + book[lang()] + ' · PDF');
      row.append(a);
    }
    return row;
  }

  function jacket(id, book, overview) {
    const title = book[lang()];
    const heading = overview ? el('h1', '', title) : el('h2', '', link('#' + id, title));
    const intro = el('div', 'summary', el('span', 'eyebrow', pageCount(book)), heading);
    if (book[lang() + 'Intro']) intro.append(el('p', '', book[lang() + 'Intro']));
    const open = overview ? link('#' + id + '-1', t('Første side', 'First page'), 'primary')
                          : link('#' + id, t('Bla i boka', 'Browse book'), 'primary');
    const pdf = link(files(book).screen, t('Åpne PDF', 'Open PDF'), 'pdf');
    open.setAttribute('aria-label', open.textContent + ' · ' + title);
    pdf.setAttribute('aria-label', pdf.textContent + ' · ' + title);
    const article = el('article', 'jacket', cover(book), intro, el('div', 'actions', open, pdf), printLinks(book));
    return article;
  }

  function shelf() {
    const grid = el('div', 'shelf');
    for (const [id, book] of Object.entries(library)) grid.append(jacket(id, book, false));
    const title = t('Familiebiblioteket', 'Family library');
    document.title = title + ' · Hafreager';
    return el('section', 'library', el('h1', '', title),
      el('p', 'lede', t('Bla i bøkene og finn kildene til hver side. Du kan også skanne QR-koden i en trykt bok for å gå rett til siden.',
        'Browse the books and find the sources for each page. Scan a QR code in a printed book to jump straight to that page.')), grid);
  }

  function jump(id, number, total) {
    const input = el('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = 1;
    input.max = total;
    input.required = true;
    input.value = number;
    input.enterKeyHint = 'go';
    input.addEventListener('focus', () => input.select());
    const label = el('label', '', t('Side', 'Page'), input, '/ ' + total);
    const form = el('form', 'jump', label, el('button', '', t('Gå', 'Go')));
    form.addEventListener('submit', event => {
      event.preventDefault();
      const destination = '#' + id + '-' + input.valueAsNumber;
      if (location.hash === destination) main.querySelector('h1').focus();
      else location.hash = destination;
    });
    return form;
  }

  function contents(id, book, number) {
    const title = t('Innhold', 'Contents');
    const list = el('ol');
    const nav = el('nav', 'contents', el('h2', '', title), list);
    nav.setAttribute('aria-label', title);
    book.pages.forEach((page, i) => {
      const n = i + 1;
      const entry = link('#' + id + '-' + n, el('span', 'folio', n));
      entry.append(el('span', '', page[lang()] || t('Side ', 'Page ') + n));
      if (n === number) entry.setAttribute('aria-current', 'page');
      list.append(el('li', '', entry));
    });
    return nav;
  }

  function pager(id, number, total) {
    const prev = t('Forrige', 'Previous');
    const next = t('Neste', 'Next');
    const nav = el('nav', 'pager',
      number > 1 ? link('#' + id + '-' + (number - 1), prev, 'prev') : el('span', 'prev', prev),
      el('span', 'folio', number + ' / ' + total),
      number < total ? link('#' + id + '-' + (number + 1), next, 'next') : el('span', 'next', next));
    nav.setAttribute('aria-label', t('Bla i boka', 'Turn the page'));
    return nav;
  }

  function pageView(id, book, number) {
    const page = book.pages[number - 1];
    const total = book.pages.length;
    const folio = t('Side ', 'Page ') + number;
    const heading = page[lang()] || folio;
    document.title = [heading, book[lang()], folio].join(' · ');
    const back = link('#' + id, book[lang()], 'back');
    back.append(el('span', '', t('Innhold', 'Contents')));
    const pagePdf = link(files(book).screen + '#page=' + number, t('Åpne PDF', 'Open PDF'), 'pdf');
    pagePdf.setAttribute('aria-label', t('Åpne side ', 'Open page ') + number + t(' i PDF', ' in PDF'));
    const article = el('article', 'reading', el('div', 'page-tools', jump(id, number, total), pagePdf),
      el('h1', '', heading));
    const links = page[lang() + 'Links'];
    const text = page[lang() + 'Text'];
    const illustration = page[lang() + 'Image'];
    if (illustration) {
      const image = el('img');
      image.alt = t('Boksiden med bilder og tekst', 'Book page with images and text');
      image.loading = 'lazy';
      image.src = illustration;
      const full = link(illustration, image, 'facsimile');
      full.target = '_blank';
      full.rel = 'noopener';
      if (text.length > 1) {
        const summary = el('summary', '', t('Se hele boksiden', 'See the entire page'));
        article.append(el('details', 'page-scan', summary, full));
      } else article.append(full);
    }
    const headings = page[lang() + 'Headings'] || [];
    text.forEach((paragraph, index) => article.append(headings.includes(index)
      ? el('h2', 'subhead', paragraph) : el('p', 'prose', paragraph)));
    if (page.limited) article.append(el('p', 'hint', t(
      'For enkelte kilder har vi bare katalogopplysninger. Du kan slå dem opp i kildearkivet.',
      'Some sources are available as catalogue entries only. See their archive records below.')));
    if (links.length) {
      const list = el('ul', 'links');
      const root = new URL('../', location.href);
      for (const [title, path] of links) {
        const url = new URL(path, root);
        if (!url.href.startsWith(root.href)) continue;
        const ref = /^(\d{3})\s*·\s*(.+)$/.exec(title);
        const a = link(url.href, ref ? el('span', 'folio', ref[1]) : title);
        if (ref) {
          a.setAttribute('aria-label', title);
          a.append(el('span', '', ref[2]));
        }
        list.append(el('li', '', a));
      }
      article.append(el('h2', 'eyebrow', t('Kilder og lenker', 'Sources and links')), list);
    }
    if (!text.length && !links.length) {
      article.append(el('p', 'hint', t('Åpne PDF-en for å se hele siden.', 'Open the PDF to see the full page.')));
    }
    article.append(pager(id, number, total));
    const body = el('div', 'page', back, article, printLinks(book));
    return el('div', 'reader', body, contents(id, book, number));
  }

  function render(moveFocus = false) {
    if (!library) return;
    const [, id, page] = /^#([a-z]+)(?:-(\d+))?$/.exec(location.hash) || [];
    const book = Object.hasOwn(library, id) && library[id];
    const n = Number(page);
    allBooks.hidden = !book;
    if (!book) {
      main.replaceChildren(shelf());
    } else if (n > 0 && n <= book.pages.length) {
      main.replaceChildren(pageView(id, book, n));
      const current = main.querySelector('[aria-current]');
      const nav = current.closest('nav');
      nav.scrollTop = Math.max(0, current.offsetTop - nav.clientHeight / 3);
    } else {
      document.title = book[lang()] + ' · Hafreager';
      main.replaceChildren(el('div', 'overview',
        el('div', 'book', jacket(id, book, true), jump(id, 1, book.pages.length)), contents(id, book)));
    }
    const heading = main.querySelector('h1');
    heading.tabIndex = -1;
    if (moveFocus) {
      window.scrollTo(0, 0);
      heading.focus({preventScroll: true});
    }
  }

  function failed() {
    const message = el('p', '', t('Kunne ikke laste inn bøkene.', 'Could not load the books.'));
    const retry = el('button', '', t('Prøv igjen', 'Try again'));
    retry.onclick = () => location.reload();
    main.replaceChildren(message, retry);
  }

  window.addEventListener('family-language', () => library === null ? failed() : render());
  window.addEventListener('hashchange', () => render(true));
  fetch('data.json')
    .then(response => {
      if (!response.ok) throw new Error(response.status);
      return response.json();
    })
    .then(data => { library = data; render(); })
    .catch(error => {
      console.error(error);
      library = null;
      failed();
    });
})();
