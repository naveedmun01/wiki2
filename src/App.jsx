import React, { useState, useEffect, useRef } from 'react'

function escapeHtml(str) {
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
}

function parseTitleFromHref(href) {
  if (!href) return ''
  try {
    var s = href.replace(/^\/wiki\//,'').replace(/_/g,' ');
    return decodeURIComponent(s)
  } catch(e) { return href }
}

export default function App(){
  var stateQuery = useState('')
  var query = stateQuery[0]
  var setQuery = stateQuery[1]

  var stateResults = useState([])
  var results = stateResults[0]
  var setResults = stateResults[1]

  var stateFeed = useState([])
  var feed = stateFeed[0]
  var setFeed = stateFeed[1]

  var feedRef = useRef([])
  var stateLoading = useState(false)
  var loading = stateLoading[0]
  var setLoading = stateLoading[1]

  var stateDark = useState(function(){ try{ return window.localStorage.getItem('wikimodern:theme') === 'dark' } catch(e){ return false } }())
  var dark = stateDark[0]
  var setDark = stateDark[1]

  var sentinelRef = useRef(null)

  useEffect(function(){
    try{ if (dark) document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark') } catch(e){}
    try{ window.localStorage.setItem('wikimodern:theme', dark ? 'dark' : 'light') } catch(e){}
  }, [dark])

  useEffect(function(){
    if (!query) { setResults([]); return }
    var controller = null
    try { controller = new AbortController() } catch(e) { controller = null }
    var url = 'https://en.wikipedia.org/w/api.php?action=opensearch&format=json&origin=*&search=' + encodeURIComponent(query)
    try{ fetch(url, controller ? { signal: controller.signal } : undefined).then(function(r){return r.json()}).then(function(data){ var titles = (data && data[1]) ? data[1] : []; setResults(Array.isArray(titles)?titles.slice(0,10):[]) }).catch(function(){}) } catch(e){}
    return function(){ try{ if (controller) controller.abort() } catch(e){} }
  }, [query])

  useEffect(function(){
    if (!feedRef.current || feedRef.current.length === 0) { loadArticle('Main Page'); loadArticle('Earth') }
    var observer = null
    var onScroll = null
    if (typeof window !== 'undefined' && 'IntersectionObserver' in window) {
      try{ observer = new IntersectionObserver(function(entries){ if (entries && entries[0] && entries[0].isIntersecting) loadNext() }, { rootMargin: '300px' }); if (sentinelRef.current) observer.observe(sentinelRef.current) } catch(e){ observer = null }
    }
    if (!observer) { onScroll = function(){ try{ var s = sentinelRef.current; if (!s) return; var r = s.getBoundingClientRect(); if (r.top < (window.innerHeight+300)) loadNext() } catch(e){} }; try{ window.addEventListener('scroll', onScroll) } catch(e){} }
    return function(){ try{ if (observer && observer.disconnect) observer.disconnect() } catch(e){} try{ if (onScroll) window.removeEventListener('scroll', onScroll) } catch(e){} }
  }, [])

  function fetchArticle(title){
    setLoading(true)
    var url = 'https://en.wikipedia.org/api/rest_v1/page/mobile-sections/' + encodeURIComponent(title)
    return fetch(url).then(function(res){ if (!res || !res.ok) throw new Error('Not found'); return res.json() }).then(function(json){
      var lead = (json && json.lead) ? json.lead : null
      var html = ''
      if (lead && lead.sections && Array.isArray(lead.sections) && lead.sections.length>0) { var parts=[]; for (var i=0;i<lead.sections.length;i++){ var s=lead.sections[i]; parts.push((s && s.text)?s.text:'') } html = parts.join('') }
      else if (lead && lead.text) html = lead.text
      var titleOut = (lead && lead.displaytitle) ? lead.displaytitle : title
      setLoading(false)
      return { title: titleOut, html: html }
    }).catch(function(){ setLoading(false); return { title: title, html: '<p>Failed to load <strong>'+escapeHtml(title)+'</strong></p>' } })
  }

  function loadArticle(title){ return fetchArticle(title).then(function(a){ setFeed(function(prev){ var next = prev.concat([a]); feedRef.current = next; return next }) }) }

  function loadNext(){ var last = (feedRef.current && feedRef.current.length)? feedRef.current[feedRef.current.length-1] : null; if (!last) { loadArticle('Main Page'); return }
    try{ var div = document.createElement('div'); div.innerHTML = last.html || ''; var a = div.querySelector('a[href^="/wiki/"]'); var title = a? parseTitleFromHref(a.getAttribute('href')): null; if (title) { return loadArticle(title) } } catch(e){}
    return fetch('https://en.wikipedia.org/api/rest_v1/page/random/title').then(function(r){ return r.json() }).then(function(rjson){ var t='Earth'; if (rjson && Array.isArray(rjson.items) && rjson.items.length>0 && rjson.items[0] && rjson.items[0].title) t = rjson.items[0].title; return loadArticle(t) }).catch(function(){ return loadArticle('Earth') })
  }

  function handleSuggestionClick(title){ loadArticle(title); setResults([]); setQuery('') }
  function handleInArticleLinkClick(e){ var el = e.target; while (el && el.nodeName !== 'A') el = el.parentElement; if (!el) return; var href = el.getAttribute('href'); if (href && href.indexOf('/wiki/')===0){ try{ e.preventDefault() }catch(err){} var title = parseTitleFromHref(href); loadArticle(title) }
  function handleSearchChange(e){ setQuery(e.target.value) }
  function toggleDark(){ setDark(function(p){ return !p }) }

  var suggestionElements = null
  if (results && results.length>0){ suggestionElements = []; for (var ri=0; ri<results.length; ri++){ (function(title){ var handler = function(){ handleSuggestionClick(title) }; suggestionElements.push(React.createElement('li', { key: title, className: 'px-3 py-2 hover:bg-gray-100 dark:hover:bg-gray-600 cursor-pointer', onClick: handler }, title)) })(results[ri]) } }

  var feedElements = []
  for (var fi=0; fi<feed.length; fi++){ var f = feed[fi]; feedElements.push(React.createElement('article', { key: fi, className: 'bg-white dark:bg-gray-800 rounded-2xl p-6 shadow-sm' }, React.createElement('h2', { className: 'text-xl font-semibold mb-2' }, f.title), React.createElement('div', { className: 'prose dark:prose-invert max-w-none', dangerouslySetInnerHTML: { __html: f.html } }))) }

  var testCases = [ { input: '/wiki/Space_Exploration', expected: 'Space Exploration' }, { input: '/wiki/Albert_Einstein', expected: 'Albert Einstein' }, { input: '/wiki/Special:Random', expected: 'Special:Random' }, { input: '/wiki/United_States', expected: 'United States' }, { input: '/wiki/Na%25ve', expected: 'Na%ve' } ]
  var testResults = []
  for (var ti=0; ti<testCases.length; ti++){ var tc = testCases[ti]; var got = parseTitleFromHref(tc.input); var pass = (got === tc.expected); testResults.push({ input: tc.input, expected: tc.expected, got: got, pass: pass }) }
  var testElements = []
  for (var tix=0; tix<testResults.length; tix++){ var tr = testResults[tix]; var cls = 'text-sm ' + (tr.pass ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'); testElements.push(React.createElement('li', { key: tix, className: cls }, React.createElement('strong', null, tr.input), ' -> expected: ', React.createElement('em', null, tr.expected), ', got: ', React.createElement('em', null, tr.got), ' - ', tr.pass ? 'PASS' : 'FAIL')) }

  return React.createElement('div', { className: 'min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100' },
    React.createElement('header', { className: 'sticky top-0 bg-white dark:bg-gray-800 shadow-sm z-20' },
      React.createElement('div', { className: 'max-w-4xl mx-auto px-4 py-3 flex items-center gap-4' },
        React.createElement('div', { className: 'text-2xl font-bold' }, 'WikiModern'),
        React.createElement('div', { className: 'flex-1 relative' },
          React.createElement('input', { value: query, onChange: handleSearchChange, placeholder: 'Search Wikipedia...', className: 'w-full rounded-md border px-3 py-2 bg-white dark:bg-gray-700' }),
          suggestionElements ? React.createElement('ul', { className: 'absolute left-0 right-0 mt-1 bg-white dark:bg-gray-700 border rounded-md max-h-60 overflow-auto' }, suggestionElements) : null
        ),
        React.createElement('button', { onClick: toggleDark, className: 'px-3 py-2 rounded-md border' }, dark ? 'Light' : 'Dark')
      )
    ),

    React.createElement('main', { className: 'max-w-4xl mx-auto px-4 py-6' },
      React.createElement('div', { className: 'grid grid-cols-1 lg:grid-cols-4 gap-6' },
        React.createElement('section', { className: 'lg:col-span-3 space-y-6', onClick: handleInArticleLinkClick },
          feedElements,
          React.createElement('div', { ref: sentinelRef, className: 'py-8 text-center' }, loading ? 'Loading more...' : 'Scroll to load more articles'),
          React.createElement('div', { className: 'bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm' }, React.createElement('h3', { className: 'font-semibold' }, 'Self-tests (no network)'), React.createElement('ul', null, testElements))
        ),

        React.createElement('aside', { className: 'lg:col-span-1 space-y-4' },
          React.createElement('div', { className: 'bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm' }, React.createElement('h3', { className: 'font-semibold' }, 'Trending'), React.createElement('p', { className: 'text-sm text-gray-600 dark:text-gray-300' }, 'Example placeholders - integrate later with Trending API or analytics.')),
          React.createElement('div', { className: 'bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm' }, React.createElement('h3', { className: 'font-semibold' }, 'Ad Placeholder'), React.createElement('div', { className: 'mt-4 h-40 bg-gray-100 dark:bg-gray-700 rounded-md flex items-center justify-center' }, 'Ads'))
        )
      )
    ),

    React.createElement('footer', { className: 'text-center py-6 text-sm text-gray-600 dark:text-gray-400' }, 'Built with love - WikiModern (Netlify-ready) - Parser-safe version')
  )
}