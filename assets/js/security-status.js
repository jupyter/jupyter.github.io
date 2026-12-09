// Draws each topic of /security/status from the JSON of the Jupyter Security
// Inventory (_includes/security-topic.html). Text from the data only ever
// becomes text, never HTML.
(function () {
  // Update these each October, from https://devguide.python.org/versions/
  var OLDEST_PYTHON_WITH_SECURITY_FIXES = '3.11';
  var OLDEST_PYTHON_WITH_BUG_FIXES = '3.14';

  var NA = 'not applicable'; // as in the history of the data
  var STATUSES = ['done', 'partial', 'missing', NA];
  var GROUPS = {
    owner: function (repo) { return repo.owner || 'no owner'; },
    organization: function (repo) { return repo.repo.split('/')[0]; }
  };

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (key) { node[key] = props[key]; });
    (children || []).forEach(function (child) { node.append(child); });
    return node;
  }

  function statusOf(repo) {
    return repo.done ? 'done' : repo.partial ? 'partial' : 'missing';
  }

  // What a topic draws: `items`, and the `keys` that color them.
  function statusView(data, labels) {
    var skipped = data.not_applicable || [];
    function keyOf(repo) { return skipped.indexOf(repo) >= 0 ? NA : statusOf(repo); }
    function label(status) { return status === NA ? 'Not applicable' : labels[status]; }
    var view = {
      noun: 'repositories',
      keyName: 'Status',
      items: data.repos.concat(skipped),
      keys: STATUSES,
      keyOf: keyOf,
      label: label,
      mark: function (status, className) {
        return el('span', { className: className + ' security-' + status.replace(' ', '-') });
      },
      header: ['repository', 'status', 'files', 'downloads/month'],
      cells: function (repo) {
        return [repoLink(repo), [view.mark(keyOf(repo), 'security-key'), label(keyOf(repo))],
          fileLinks(repo), number(repo.downloads)];
      }
    };
    return view;
  }

  function compareVersions(a, b) {
    return a.localeCompare(b, 'en', { numeric: true });
  }

  function pythonSupport(version) {
    if (version === 'any') return '';
    if (compareVersions(version, OLDEST_PYTHON_WITH_SECURITY_FIXES) < 0) return 'end of life';
    return compareVersions(version, OLDEST_PYTHON_WITH_BUG_FIXES) < 0 ? 'security fixes only' : 'supported';
  }

  // One item per PyPI package, most downloaded first, with what is known of its repository
  function packagesOf(data) {
    var items = [];
    var archived = data.archived_repos || [];
    data.repos.concat(archived).forEach(function (repo) {
      repo.packages.forEach(function (p) {
        var conda = p.conda_downloads;
        items.push(Object.assign({}, p, {
          downloads: p.downloads == null && conda == null ? null : (p.downloads || 0) + (conda || 0),
          pypi: p.downloads, conda: conda, condaMonth: data.conda_month,
          repo: repo.repo, repoArchived: archived.indexOf(repo) >= 0, owner: repo.owner, tested: repo.tested_python,
          committed: repo.last_commit, ci: repo.ci, publishing: repo.pypi_publishing
        }));
      });
    });
    return items.sort(function (a, b) { return b.downloads - a.downloads; });
  }

  function packageLink(p) {
    return [el('a', { href: 'https://pypi.org/project/' + p.name + '/', textContent: p.name }), archivedNote(p.archived)];
  }

  var PUBLISHING = { token: 'a workflow with a token', workflow: 'a workflow', releaser: 'Jupyter Releaser' };

  // One item per PyPI package: whether every file of its latest release has an attestation
  function attestationView(data) {
    function keyOf(p) { return p.attested ? 'done' : p.publishing === 'token' ? 'switch' : 'missing'; }
    function label(key) {
      return { done: 'Attested', switch: 'Not attested, publishes with a token', missing: 'Not attested' }[key];
    }
    function mark(key, className) { return el('span', { className: className + ' security-' + key }); }
    var view = {
      noun: 'packages',
      keyName: 'Status',
      items: packagesOf(data),
      keys: ['done', 'switch', 'missing'],
      keyOf: keyOf,
      label: label,
      mark: mark,
      // a day of the history: the days before the scans knew how packages publish have no token count
      history: function (day, date) {
        var token = day.token || 0;
        return { date: date, done: day.attested, switch: token, missing: day.packages - day.attested - token };
      },
      headline: ' packages have attestations on their latest release',
      header: ['package', 'repository', 'attestations', 'latest release', 'publishes from', 'downloads/month'],
      cells: function (p) {
        return [packageLink(p), [repoLink(p), archivedNote(p.repoArchived)], [mark(keyOf(p), 'security-key'), label(keyOf(p))],
          p.published ? timeAgo(p.published) : '', PUBLISHING[p.publishing] || '', downloadsOf(p)];
      }
    };
    return view;
  }

  // One item per npm package: whether its latest version has provenance, which is npm's attestation
  function npmView(data) {
    var view = attestationView(data);
    view.keys = ['done', 'token', 'missing'];
    view.doneKeys = ['done', 'token'];
    view.keyOf = function (p) { return !p.attested ? 'missing' : p.trusted_publishing ? 'done' : 'token'; };
    view.label = function (key) {
      return { done: 'Attested, trusted publishing', token: 'Attested, published with a token', missing: 'Not attested' }[key];
    };
    // attested with a token is what is left of the attested ones; older history has no trusted count
    view.history = function (day, date) {
      var trusted = day.trusted == null ? day.attested : day.trusted;
      return { date: date, done: trusted, token: day.attested - trusted, missing: day.packages - day.attested };
    };
    var items = [];
    var archived = data.archived_repos || [];
    data.repos.concat(data.not_applicable, archived).forEach(function (repo) {
      (repo.npm_packages || []).forEach(function (p) {
        // deprecated is left out of the counts, as archived is
        items.push(Object.assign({
          repo: repo.repo, repoArchived: archived.indexOf(repo) >= 0, owner: repo.owner, archived: p.deprecated
        }, p));
      });
    });
    view.items = items.sort(function (a, b) { return b.downloads - a.downloads; });
    view.header = ['package', 'repository', 'attestations', 'trusted publishing', 'latest release', 'downloads/month'];
    view.cells = function (p) {
      var key = view.keyOf(p);
      var link = el('a', { href: 'https://www.npmjs.com/package/' + p.name, textContent: p.name });
      return [[link, archivedNote(p.deprecated, 'deprecated')], [repoLink(p), archivedNote(p.repoArchived)],
        [view.mark(key, 'security-key'), view.label(key)], p.trusted_publishing ? 'yes' : 'no',
        p.published ? timeAgo(p.published) : '', number(p.downloads)];
    };
    return view;
  }

  // One item per PyPI package, colored by the oldest Python its latest release supports.
  function pythonView(data) {
    var items = packagesOf(data);
    function keyOf(p) { return p.oldest_python || 'any'; }
    var versions = Array.from(new Set(items.map(keyOf))).filter(function (key) { return key !== 'any'; });
    versions.sort(compareVersions);
    // "-" when it's the same as in the latest release, but it still sorts as its version
    function onGitHub(p) {
      var version = p.repo_oldest_python || '';
      var cell = el('span', { textContent: version && version === p.oldest_python ? '-' : version });
      cell.dataset.sort = version;
      return cell;
    }
    // the newer the Python, the further right
    function shifted(key) {
      var cell = el('span', {}, [view.mark(key, 'security-key'), key]);
      cell.style.marginLeft = view.keys.indexOf(key) * 0.8 + 'em';
      cell.style.whiteSpace = 'nowrap';
      return cell;
    }
    var view = {
      noun: 'packages',
      keyName: 'Oldest Python',
      items: items,
      keys: ['any'].concat(versions),
      keyOf: keyOf,
      label: function (key) { return key === 'any' ? 'Any Python' : 'Python ' + key + ' (' + pythonSupport(key) + ')'; },
      // from yellow to purple, darker for newer versions, so the order shows without the hues
      mark: function (key, className) {
        var mark = el('span', { className: className + (key === 'any' ? ' security-missing' : '') });
        if (key !== 'any') {
          var age = versions.indexOf(key) / Math.max(versions.length - 1, 1);
          mark.style.backgroundColor = 'oklch(' + (82 - 50 * age) + '% 0.13 ' + (90 + 215 * age) + ')';
        }
        return mark;
      },
      header: ['package', 'repository', 'latest release', 'oldest Python, released',
        'oldest Python, on GitHub', 'newest Python, tested', 'last commit', 'downloads/month'],
      cells: function (p) {
        return [packageLink(p), [repoLink(p), archivedNote(p.repoArchived)],
          p.published ? timeAgo(p.published) : '', shifted(keyOf(p)), onGitHub(p),
          p.tested || '', p.committed ? [timeAgo(p.committed), ciMark(p.ci)] : '',
          downloadsOf(p)];
      }
    };
    return view;
  }

  var COMPACT = new Intl.NumberFormat('en', { notation: 'compact', minimumFractionDigits: 1, maximumFractionDigits: 1 });

  // Always one decimal, so that the points line up in a right-aligned column
  function compact(value) {
    return value < 1000 ? String(value) : COMPACT.format(value);
  }

  // Compact text, the exact number on hover. data-sort keeps the sort on the real number.
  function number(value, tip) {
    if (value == null) return '';
    var span = el('span', { className: 'security-downloads', textContent: compact(value) });
    span.title = tip || value.toLocaleString('en-US');
    span.dataset.sort = value;
    return span;
  }

  function downloadsOf(p) {
    if (p.conda == null) return number(p.downloads);
    var month = p.condaMonth ? ' (' + p.condaMonth + ')' : '';
    return number(p.downloads, 'PyPI ' + (p.pypi || 0).toLocaleString('en-US') + ' + conda-forge ' +
      p.conda.toLocaleString('en-US') + month);
  }

  // "3 months ago", with the date on hover
  function timeAgo(date) {
    var days = Math.max(0, Math.floor((Date.now() - new Date(date)) / 864e5));
    var ago = days < 31 ? [days, 'day'] : days < 365 ? [Math.floor(days / 30.5), 'month'] : [Math.floor(days / 365.25) || 1, 'year'];
    var text = days ? new Intl.RelativeTimeFormat('en').format(-ago[0], ago[1]) : 'today';
    var time = el('time', { dateTime: date, textContent: text });
    time.dataset.tip = time.dataset.sort = date;
    return time;
  }

  // Whether CI passes on the default branch; nothing if it's unknown or still running
  function ciMark(ci) {
    if (['success', 'failure', 'error'].indexOf(ci) < 0) return '';
    var passes = ci === 'success';
    var mark = el('span', {
      className: passes ? 'security-ci-passes' : 'security-ci-fails',
      role: 'img',
      ariaLabel: passes ? 'CI passes' : 'CI fails',
      textContent: passes ? '\u2713' : '\u2717'
    });
    mark.dataset.tip = mark.ariaLabel;
    return mark;
  }

  // on PyPI for a package, on GitHub for a repository
  function archivedNote(archived, word) {
    return archived ? el('span', { className: 'security-archived', textContent: ' (' + (word || 'archived') + ')' }) : '';
  }

  function repoLink(item) {
    return el('a', { href: 'https://github.com/' + item.repo, textContent: item.repo });
  }

  // Nothing is left to do on what is archived, so the bars and totals skip it
  function live(items) {
    return items.filter(function (item) { return !item.archived && !item.repoArchived; });
  }

  // How many are done. npm's attested packages come in two kinds, by trusted publishing or with a token.
  function doneOf(counts, view) {
    return (view.doneKeys || ['done']).reduce(function (sum, key) { return sum + (counts[key] || 0); }, 0);
  }

  function count(items, view) {
    var counts = {};
    view.keys.forEach(function (key) { counts[key] = 0; });
    live(items).forEach(function (item) { counts[view.keyOf(item)] += 1; });
    return counts;
  }

  // `total` is what a full-width bar stands for
  function bar(counts, total, view) {
    return el('div', { className: 'security-bar', ariaHidden: 'true' }, view.keys.filter(function (key) {
      return counts[key];
    }).map(function (key) {
      var part = view.mark(key, '');
      part.dataset.tip = view.label(key) + ': ' + counts[key];
      part.style.width = counts[key] * 100 / total + '%';
      return part;
    }));
  }

  function select(label, options, onchange) {
    var input = el('select', { onchange: onchange }, options.map(function (option) {
      return el('option', { value: option[0], textContent: option[1] });
    }));
    return { input: input, label: el('label', {}, [label + ' ', input]) };
  }

  // With `sort`, its columns can be sorted: `onsort` gets the one that was clicked.
  function table(header, rows, sort, onsort) {
    return el('div', { className: 'security-table' }, [el('table', {}, [
      el('thead', {}, [el('tr', {}, header.map(function (name, column) {
        if (!sort) return el('th', { scope: 'col', textContent: name });
        var order = sort.column !== column ? 'none' : sort.descending ? 'descending' : 'ascending';
        return el('th', { scope: 'col', ariaSort: order }, [
          el('button', { type: 'button', textContent: name, onclick: function () { onsort(column); } })
        ]);
      }))]),
      el('tbody', {}, rows)
    ])]);
  }

  function row(cells) {
    return el('tr', {}, cells.map(function (cell) { return el('td', {}, [].concat(cell)); }));
  }

  // Compares the text, or data-sort, of two rows in a column, with empty cells always last.
  function compareRows(sort) {
    function value(tr) {
      var cell = tr.children[sort.column];
      var custom = cell.querySelector('[data-sort]');
      var text = custom ? custom.dataset.sort : cell.textContent.replace(/,/g, '');
      return text === 'any' ? '0' : text; // any Python is older than all the versions
    }
    return function (a, b) {
      var x = value(a), y = value(b);
      if (!x || !y) return !x - !y;
      return x.localeCompare(y, 'en', { numeric: true }) * (sort.descending ? -1 : 1);
    };
  }

  function fileLinks(repo) {
    return repo.evidence.map(function (path) {
      var url = 'https://github.com/' + repo.repo + '/blob/' + repo.commit + '/' +
        path.split('/').map(encodeURIComponent).join('/');
      var name = path.replace(/^\.github\/workflows\//, ''); // the same for every workflow
      return el('div', {}, [el('a', { href: url, textContent: name })]);
    });
  }

  // One [date, numbers] per week or per day. One without numbers of its own repeats those of the one before.
  function resample(history, daily) {
    var byDate = {};
    var dates = [];
    history.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).forEach(function (day) {
      var date = new Date(day.date);
      var start = date - (daily ? 0 : (date.getUTCDay() + 6) % 7 * 864e5); // that day, or its Monday
      byDate[start] = day;
      dates.push(start);
    });
    var filled = [];
    var step = (daily ? 1 : 7) * 864e5;
    for (var start = dates[0], day; start <= dates[dates.length - 1]; start += step) {
      day = byDate[start] || day;
      filled.push([new Date(start).toISOString().slice(0, 10), day]);
    }
    return filled;
  }

  // The history only has the days the numbers changed, so the newest ones still hold on the day of the update
  function upToDate(data) {
    var newest = data.history.reduce(function (a, b) { return a.date > b.date ? a : b; });
    return data.history.concat(Object.assign({}, newest, { date: data.updated }));
  }

  function timeGraph(history, view) {
    var select = el('select', {}, [el('option', { textContent: 'week' }), el('option', { textContent: 'day' })]);
    var graph = el('div');
    function redraw() { graph.replaceChildren(bars(history, view, select.value === 'day')); }
    select.addEventListener('change', redraw);
    redraw();
    return el('div', {}, [el('div', { className: 'security-filters' }, [el('label', {}, ['One bar per ', select])]), graph]);
  }

  function bars(history, view, daily) {
    var weeks = resample(history, daily);
    var most = Math.max.apply(null, weeks.map(function (week) {
      return view.keys.reduce(function (sum, key) { return sum + week[1][key]; }, 0);
    })) || 1;
    var columns = weeks.map(function (week) {
      var column = el('div', {}, view.keys.map(function (key) {
        var part = view.mark(key, '');
        part.style.height = week[1][key] * 100 / most + '%';
        return part;
      }));
      column.dataset.tip = (daily ? '' : 'Week of ') + week[0] + ': ' + view.keys.map(function (key) {
        return view.label(key) + ' ' + week[1][key];
      }).join(' \u00b7 ');
      return column;
    });
    return el('div', { className: 'security-graph' }, [
      el('div', { className: 'security-graph-counts' }, [el('span', { textContent: most }), el('span', { textContent: 0 })]),
      el('div', { className: 'security-graph-plot', ariaHidden: 'true' }, columns),
      el('div', { className: 'security-graph-dates' }, [
        el('span', { textContent: weeks[0][0] }), el('span', { textContent: weeks[weeks.length - 1][0] })
      ])
    ]);
  }

  // The versions on one line, after how well each group of them is supported
  function pythonLegend(view) {
    var groups = {};
    view.keys.forEach(function (key) {
      var support = pythonSupport(key);
      (groups[support] = groups[support] || []).push(el('span', {}, [view.mark(key, 'security-key'), key]));
    });
    return el('ul', { className: 'security-legend security-legend-short' }, Object.keys(groups).map(function (support) {
      return el('li', {}, (support ? [support + ':'] : []).concat(groups[support]));
    }));
  }

  // The inventory updates every day, so data over a week old means that something broke.
  function updatedNote(date, how) {
    var days = Math.floor((Date.now() - new Date(date)) / 864e5);
    var stale = days > 7;
    return el('p', { className: stale ? 'security-stale' : 'security-note' }, [
      'Last updated on ' + date + (stale ? ', ' + days + ' days ago. These numbers may be out of date. ' : '. '),
      el('a', { href: how, textContent: 'How we check' })
    ]);
  }

  // The two colors of "done" and "missing", for the graphs that have no table view of their own
  function simpleView(done, rest) {
    return {
      keys: ['done', 'missing'],
      label: function (key) { return key === 'done' ? done : rest; },
      mark: function (key) { return el('span', { className: 'security-' + key }); }
    };
  }

  // A graph over time with a title. Each of `days` has a date and a number for each of the view's keys.
  function progressGraph(title, days, view) {
    if (!days.length) return '';
    return el('div', {}, [el('h3', { textContent: title }), timeGraph(days, view)]);
  }

  // SECURITY.md as a tree. Under an organization without one are all its repositories, with or without their own;
  // under an organization with one, only those whose own file replaces it.
  function drawPolicies(root, data) {
    function link(repo, path, text) {
      return el('a', { href: 'https://github.com/' + repo + '/blob/HEAD/' + path, textContent: text });
    }
    function mark(has) {
      return el('span', { className: has ? 'security-yes' : 'security-no', textContent: has ? '\u2713 ' : '\u2717 ' });
    }
    var names = data.repos.concat(data.not_applicable).map(function (repo) { return repo.repo; });
    var orgs = data.organizations.map(function (org) {
      var paths = {};
      org.own.forEach(function (found) { paths[found.repo] = found.path; });
      var shown = org.security_policy ? Object.keys(paths) : names.filter(function (name) {
        return name.split('/')[0] === org.name;
      });
      shown.sort(function (a, b) { return !paths[a] - !paths[b] || a.localeCompare(b); });
      var uncovered = org.security_policy ? 0 : org.repos - org.own.length;
      return Object.assign({ paths: paths, shown: shown, uncovered: uncovered }, org);
    }).sort(function (a, b) {
      return !!a.security_policy - !!b.security_policy || b.uncovered - a.uncovered || a.name.localeCompare(b.name);
    });
    var covered = orgs.reduce(function (total, org) { return total + org.repos - org.uncovered; }, 0);
    var total = orgs.reduce(function (sum, org) { return sum + org.repos; }, 0);
    tally(root, covered, total);

    function node(org) {
      var github = org.name + '/.github';
      var note = org.security_policy
        ? [link(github, org.security_policy, 'organization SECURITY.md'), org.shown.length ? ', replaced in:' : '']
        : ['no organization SECURITY.md: ' + (org.dot_github ? 'add one to ' : 'create ') + github];
      return el('li', {}, [
        mark(org.security_policy), el('strong', { textContent: org.name }), ' \u2014 '
      ].concat(note, [
        el('ul', {}, org.shown.map(function (repo) {
          var name = repo.split('/')[1];
          return el('li', {}, [mark(org.paths[repo]), org.paths[repo] ? link(repo, org.paths[repo], name)
            : el('a', { href: 'https://github.com/' + repo, textContent: name })]);
        }))
      ]));
    }

    root.replaceChildren(
      updatedNote(data.updated, root.dataset.source.replace(/json$/, 'html')),
      el('p', { className: 'security-headline' }, [
        el('strong', { textContent: orgs.filter(function (org) { return org.security_policy; }).length }),
        ' of ' + orgs.length + ' organizations have a SECURITY.md in their .github repository. ' +
          covered + ' of ' + total + ' repositories are covered.'
      ]),
      progressGraph('Repositories covered over time', (data.coverage || []).map(function (day) {
        return { date: day.date, done: day.covered, missing: day.repos - day.covered };
      }), simpleView('Covered', 'Not covered')),
      el('ul', { className: 'security-tree' }, orgs.map(node))
    );
  }

  // Owners as a tree like SECURITY.md's: under each organization, the repositories that don't have one set
  function drawOwners(root, data) {
    var orgs = {};
    data.repos.forEach(function (repo) {
      var name = repo.repo.split('/')[0];
      var org = orgs[name] = orgs[name] || { name: name, total: 0, unset: [] };
      org.total += 1;
      if (!repo.done) org.unset.push(repo.repo);
    });
    var sorted = Object.keys(orgs).map(function (name) { return orgs[name]; }).sort(function (a, b) {
      return b.unset.length - a.unset.length || a.name.localeCompare(b.name);
    });
    var unset = sorted.reduce(function (sum, org) { return sum + org.unset.length; }, 0);
    tally(root, data.repos.length - unset, data.repos.length);

    function mark(set) {
      return el('span', { className: set ? 'security-yes' : 'security-no', textContent: set ? '\u2713 ' : '\u2717 ' });
    }
    root.replaceChildren(
      updatedNote(data.updated, root.dataset.source.replace(/json$/, 'html')),
      el('p', { className: 'security-headline' }, [
        el('strong', { textContent: data.repos.length - unset }),
        ' of ' + data.repos.length + ' repositories have an owner'
      ]),
      el('ul', { className: 'security-tree' }, sorted.map(function (org) {
        return el('li', {}, [
          mark(!org.unset.length), el('strong', { textContent: org.name }),
          ' \u2014 ' + (org.unset.length ? org.unset.length + ' of ' + org.total + ' not set:' : 'set on all ' + org.total),
          el('ul', {}, org.unset.sort().map(function (repo) {
            return el('li', {}, [
              mark(false), el('a', { href: 'https://github.com/' + repo, textContent: repo.split('/')[1] })
            ]);
          }))
        ]);
      }))
    );
  }

  // pull_request_target as a tree of what is left to do: by organization, the repositories and their workflow files
  function drawTriggers(root, data) {
    var view = statusView(data, root.dataset);
    var orgs = {};
    data.repos.filter(function (repo) { return !repo.done; }).forEach(function (repo) {
      var name = repo.repo.split('/')[0];
      (orgs[name] = orgs[name] || []).push(repo);
    });
    function missing(name) {
      return orgs[name].filter(function (repo) { return !repo.partial; }).length;
    }
    var names = Object.keys(orgs).sort(function (a, b) { return missing(b) - missing(a) || a.localeCompare(b); });
    var left = names.reduce(function (sum, name) { return sum + missing(name); }, 0);
    tally(root, data.repos.filter(function (repo) { return repo.done; }).length, data.repos.length);

    function line(repo) {
      var files = repo.evidence.map(function (path) {
        var href = 'https://github.com/' + repo.repo + '/blob/' + repo.commit + '/' + path;
        return [' ', el('a', { href: href, textContent: path.replace('.github/workflows/', '') })];
      });
      return el('li', {}, [
        el('span', { className: repo.partial ? 'security-maybe' : 'security-no', textContent: repo.partial ? '~ ' : '\u2717 ' }),
        el('a', { href: 'https://github.com/' + repo.repo, textContent: repo.repo.split('/')[1] }),
        repo.partial ? ' (reviewed or disabled):' : ':'
      ].concat(...files));
    }

    root.replaceChildren(
      updatedNote(data.updated, root.dataset.source.replace(/json$/, 'html')),
      el('p', { className: 'security-headline' }, [
        el('strong', { textContent: left }),
        ' of ' + (data.repos.length) + ' repositories with workflows have a pull_request_target one to fix'
      ]),
      el('h3', { textContent: 'Over time' }),
      // only the repositories with workflows
      timeGraph(upToDate(data), Object.assign({}, view, { keys: ['done', 'partial', 'missing'] })),
      el('h3', { textContent: 'Left to do' }),
      el('ul', { className: 'security-tree security-files' }, names.map(function (name) {
        return el('li', {}, [el('strong', { textContent: name }), el('ul', {}, orgs[name].sort(function (a, b) {
          return a.partial - b.partial || a.repo.localeCompare(b.repo);
        }).map(line))]);
      }))
    );
  }

  // "(done/total)" after the tab's name, to see at a glance what is left
  function tally(root, done, total) {
    var tab = document.querySelector('a[href="#' + root.closest('section').id + '"]');
    tab.append(el('span', {
      className: done === total ? 'security-tally security-yes' : 'security-tally',
      textContent: ' (' + done + '/' + total + ')'
    }));
  }

  function draw(root, data) {
    if (root.dataset.view === 'triggers') return drawTriggers(root, data);
    if (root.dataset.view === 'owners') return drawOwners(root, data);
    if (root.dataset.view === 'organizations') return drawPolicies(root, data);
    var kind = root.dataset.view;
    var byStatus = !kind; // repositories by their status; the other kinds show packages
    var hasDone = kind !== 'python';
    var view = byStatus ? statusView(data, root.dataset)
      : kind === 'attestations' ? attestationView(data) : kind === 'npm' ? npmView(data) : pythonView(data);
    var items = view.items;
    var all = count(items, view);
    var applicable = live(items).length - (all[NA] || 0);
    var percent = applicable ? Math.floor(all.done * 100 / applicable) : 100;
    if (hasDone) tally(root, doneOf(all, view), applicable);
    else {
      tally(root, live(items).filter(function (p) {
        return p.oldest_python && compareVersions(p.oldest_python, OLDEST_PYTHON_WITH_SECURITY_FIXES) >= 0;
      }).length, live(items).length);
    }

    var sort = { column: view.header.length - 1, descending: true }; // most downloaded first
    var groups = el('div');
    var list = el('div');
    var found = el('p', { className: 'security-note', role: 'status' });
    var search = el('input', { type: 'search', oninput: drawRepos });
    var group = select('Group by', [['owner', 'owner'], ['organization', 'organization']], function () {
      drawGroups();
      fillNames('');
      drawRepos();
    });
    var name = select('Group', [], drawRepos);
    var status = select(view.keyName, [['', 'all']].concat(view.keys.map(function (key) {
      return [key, view.label(key)];
    })), drawRepos);
    var heading = el('h3', { tabIndex: -1, textContent: byStatus ? 'Repositories' : 'Packages' });
    var full = el('div', {}, [
      heading,
      el('div', { className: 'security-filters' }, [
        el('label', {}, ['Search ', search]), name.label, status.label
      ]),
      found, list
    ]);

    function grouped() {
      var byName = {};
      items.forEach(function (item) {
        var key = GROUPS[group.input.value](item);
        (byName[key] = byName[key] || []).push(item);
      });
      return byName;
    }

    function fillNames(value) {
      name.input.replaceChildren(el('option', { value: '', textContent: 'all' }));
      Object.keys(grouped()).sort().forEach(function (key) {
        name.input.append(el('option', { value: key, textContent: key }));
      });
      name.input.value = value;
    }

    // the most left to do first, or the most packages
    function drawGroups() {
      var byName = grouped();
      var rows = Object.keys(byName).map(function (key) {
        return { name: key, total: live(byName[key]).length, counts: count(byName[key], view) };
      }).filter(function (r) { return r.total; }).sort(function (a, b) {
        function left(r) { return r.total - doneOf(r.counts, view) - (r.counts[NA] || 0); }
        return left(b) - left(a) || a.name.localeCompare(b.name);
      });
      var most = Math.max.apply(null, rows.map(function (r) { return r.total; }));
      groups.replaceChildren(table([group.input.value, view.noun, hasDone ? 'done' : 'total'], rows.map(function (r) {
        var button = el('button', {
          type: 'button',
          textContent: r.name,
          title: 'Show the ' + view.noun + ' of ' + r.name,
          onclick: function () {
            fillNames(r.name);
            status.input.value = '';
            search.value = '';
            drawRepos();
            heading.focus(); // scrolls to it too
            heading.scrollIntoView();
          }
        });
        return row([button, bar(r.counts, most, view), hasDone ? doneOf(r.counts, view) + ' of ' + (r.total - (r.counts[NA] || 0)) : r.total]);
      })));
    }

    function drawRepos() {
      var text = search.value.trim().toLowerCase();
      var shown = items.filter(function (item) {
        return (item.repo + ' ' + (item.name || '')).toLowerCase().indexOf(text) >= 0 &&
          (!name.input.value || GROUPS[group.input.value](item) === name.input.value) &&
          (!status.input.value || view.keyOf(item) === status.input.value);
      });
      found.textContent = shown.length + ' of ' + items.length + ' ' + view.noun + '.';
      var rows = shown.map(function (item) { return row(view.cells(item)); }).sort(compareRows(sort));
      list.replaceChildren(table(view.header, rows, sort, function (column) {
        sort = { column: column, descending: sort.column === column && !sort.descending };
        drawRepos();
        list.querySelectorAll('th button')[column].focus();
      }));
    }

    drawGroups();
    fillNames('');
    drawRepos();

    root.replaceChildren(
      updatedNote(data.updated, root.dataset.source.replace(/json$/, 'html')),
      el('p', { className: 'security-headline' }, [
        el('strong', { textContent: byStatus ? percent + '%' : hasDone ? doneOf(all, view) : live(items).length }),
        byStatus ? ' done: ' + all.done + ' of ' + applicable + ' repositories it applies to'
          : hasDone ? ' of ' + live(items).length + view.headline
          : ' packages, by the oldest Python their latest release supports'
      ]),
      bar(all, live(items).length, view),
      hasDone ? el('ul', { className: 'security-legend' }, view.keys.map(function (key) {
        return el('li', {}, [
          view.mark(key, 'security-key'), view.label(key) + ': ', el('strong', { textContent: all[key] })
        ]);
      })) : pythonLegend(view),
      el('div', { className: 'security-filters' }, [group.label]),
      groups,
      // the history only counts statuses
      byStatus ? el('div', {}, [
        el('h3', { textContent: 'Over time' }),
        timeGraph(upToDate(data), view),
        el('details', {}, [
          el('summary', { textContent: 'Numbers' }),
          table(['date', 'repositories'].concat(STATUSES.map(view.label)), data.history.map(function (day) {
            return row([day.date, day['in scope']].concat(STATUSES.map(function (s) { return day[s]; })));
          }))
        ])
      ]) : '',
      kind === 'attestations' || kind === 'npm' ? progressGraph('Attested packages over time',
        (data.attestations || []).map(function (day) { return view.history(day[kind === 'npm' ? 'npm' : 'pypi'], day.date); }),
        view) : '',
      full
    );
  }

  // Shows the section of one tab: the one in the URL, or the first. Without this script, they all show.
  var tabs = Array.from(document.querySelectorAll('.security-tabs a'));
  function showTab() {
    var current = tabs.find(function (tab) { return tab.hash === location.hash; }) || tabs[0];
    tabs.forEach(function (tab) {
      tab.ariaCurrent = tab === current ? 'true' : null;
      document.querySelector(tab.hash).hidden = tab !== current;
    });
  }
  tabs.forEach(function (tab) {
    tab.addEventListener('click', function (event) {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return; // opens a new tab or window
      event.preventDefault(); // following the link would scroll past the tabs
      history.pushState(null, '', tab.hash);
      showTab();
    });
  });
  window.addEventListener('popstate', showTab);
  showTab();

  document.querySelectorAll('.security-topic').forEach(function (root) {
    // until the data arrives, or if it never does, the link to the inventory stays
    fetch(root.dataset.source)
      .then(function (response) {
        if (!response.ok) throw new Error(response.status);
        return response.json();
      })
      .then(function (data) { draw(root, data); })
      .catch(function (error) {
        console.error(error);
        root.querySelector('.security-topic-message').prepend('The results could not be loaded here. ');
      });
  });
})();
