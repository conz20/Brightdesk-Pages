// Ready-made documents. Each one is an ordinary Pages document, so every word, colour and table in it can be changed.
// After a change here, run "npm run templates:pictures": the pictures on the New page have to show what opens.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskPagesTemplates = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  /* ---------- small building blocks ---------- */
  const attributes = list =>
    Object.entries(list)
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([name, value]) => ` ${name}="${value}"`)
      .join('');
  // A line in one of the document's own styles. `more` can hold a border, a shade or tab stops.
  const p = (style, text, { border, shade, tabs, indent } = {}) =>
    `<p${attributes({ class: style && `pages-own-${style}`, 'data-pages-border': border, 'data-pages-shade': shade, 'data-pages-tabs': tabs, style: indent && `margin-left: ${indent}px` })}>${text || '<br>'}</p>`;
  const tab = '<span class="pages-tab">\t</span>\u200b';
  const list = (items, tag = 'ul') => `<${tag}>${items.map(text => `<li>${text}</li>`).join('')}</${tag}>`;
  const cell = (html, { shade, across, head } = {}) => {
    const tag = head ? 'th' : 'td';
    return `<${tag}${attributes({ 'data-pages-shade': shade, colspan: across })}>${html || '<br>'}</${tag}>`;
  };
  const table = (widths, rows, { look = 'plain', hue, parts } = {}) =>
    `<table${attributes({ 'data-pages-table': look, 'data-pages-hue': hue, 'data-pages-parts': parts, 'data-pages-columns': widths.join(' ') })}><tbody>${rows
      .map(row => `<tr>${row.map(part => (part.startsWith('<td') || part.startsWith('<th') ? part : cell(part))).join('')}</tr>`)
      .join('')}</tbody></table>`;
  // The heading row of a table. The table gives the colour, so a heading on a dark row is white.
  const headRow = (...texts) =>
    texts.map(text =>
      cell(text.startsWith('>') ? `<p style="text-align: right"><strong>${text.slice(1)}</strong></p>` : `<strong>${text}</strong>`, { head: true })
    );
  const newPage = '<hr data-pages-page-break="true">';
  const right = text => `<p style="text-align: right">${text}</p>`;

  /* ---------- the documents ---------- */
  const LIST = [
    {
      id: 'modern-resume',
      name: 'Modern resume',
      group: 'Resumes and letters',
      about: 'A resume with a coloured side panel for contact details and skills, and room for your experience.',
      inside: ['Side panel with contact details, skills and languages', 'Profile, experience and education', 'Fits on one page'],
      words: 'cv curriculum vitae job application',
      page: { margin: 'narrow' },
      styles: {
        rname: [
          'Name',
          {
            font: 'Archivo',
            size: 27,
            bold: true,
            colour: '#ffffff',
            spacing: 1,
            after: 2
          }
        ],
        rrole: ['Role', { font: 'Inter', size: 11, colour: '#bfe0de', before: 4, after: 30 }],
        rside: ['Side heading', { font: 'Archivo', size: 10.5, bold: true, colour: '#8fd0cc', before: 24, after: 9 }],
        rnote: ['Side text', { font: 'Inter', size: 9.5, colour: '#ffffff', spacing: 1.5, after: 3 }],
        rhead: ['Section heading', { font: 'Archivo', size: 15, bold: true, colour: '#14504e', before: 20, after: 10 }],
        rjob: ['Job', { font: 'Inter', size: 11, bold: true, colour: '#1c2b2a', before: 10, after: 3 }],
        rwhen: ['Place and time', { font: 'Inter', size: 9.5, colour: '#5d6f6d', after: 5 }],
        rtext: ['Text', { font: 'Inter', size: 10, colour: '#2b3635', spacing: 1.5, after: 8 }]
      },
      html: () =>
        table(
          [33, 3, 64],
          [
            [
              cell(
                p('rname', 'Amelia<br>Hartley') +
                  p('rrole', 'Project manager') +
                  p('rside', 'CONTACT') +
                  p('rnote', 'amelia@example.com') +
                  p('rnote', '0400 000 000') +
                  p('rnote', 'Melbourne, Victoria') +
                  p('rnote', 'example.com/amelia') +
                  p('rside', 'SKILLS') +
                  p('rnote', 'Planning and budgets') +
                  p('rnote', 'Leading teams') +
                  p('rnote', 'Risk and reporting') +
                  p('rnote', 'Supplier contracts') +
                  p('rnote', 'Clear writing') +
                  p('rside', 'LANGUAGES') +
                  p('rnote', 'English, first language') +
                  p('rnote', 'Italian, fluent') +
                  p('rside', 'INTERESTS') +
                  p('rnote', 'Trail running, ceramics and community gardens') +
                  p('rside', 'REFERENCES') +
                  p('rnote', 'Available on request') +
                  p('rname', '').repeat(7),
                { shade: '14504e' }
              ),
              '',
              cell(
                p('rhead', 'Profile') +
                  p(
                    'rtext',
                    'Project manager with nine years of experience in construction and public works. I bring people together early, keep plans simple and finish on time.'
                  ) +
                  p('rhead', 'Experience', { border: 't 1 s 8cc4c1' }) +
                  p('rjob', 'Senior project manager') +
                  p('rwhen', 'Northbridge Works, Melbourne | 2022 to now') +
                  p('rtext', 'Lead four teams on projects worth up to $12 million. Cut late deliveries by a third with one shared weekly plan.') +
                  p('rjob', 'Project manager') +
                  p('rwhen', 'Corella Building Group, Geelong | 2018 to 2022') +
                  p('rtext', 'Delivered eleven school and library upgrades, every one within budget. Trained six new site coordinators.') +
                  p('rjob', 'Project coordinator') +
                  p('rwhen', 'Corella Building Group, Geelong | 2016 to 2018') +
                  p('rtext', 'Kept schedules, orders and safety records for three building sites.') +
                  p('rhead', 'Education', { border: 't 1 s 8cc4c1' }) +
                  p('rjob', 'Bachelor of Construction Management') +
                  p('rwhen', 'Your university | 2012 to 2015') +
                  p('rjob', 'Certificate in Project Leadership') +
                  p('rwhen', 'Your college | 2019') +
                  p('rhead', 'Achievements', { border: 't 1 s 8cc4c1' }) +
                  p('rtext', 'Team of the year, 2023. Speaker at two industry events on planning with small teams.')
              )
            ]
          ]
        )
    },
    {
      id: 'classic-resume',
      name: 'Classic resume',
      group: 'Resumes and letters',
      about: 'A calm, traditional resume in a serif font. Good for law, teaching, government and finance.',
      inside: ['Centred name and contact line', 'Dates lined up at the right', 'Experience, education and skills'],
      words: 'cv curriculum vitae traditional job application',
      page: { margin: 'moderate' },
      styles: {
        cname: [
          'Name',
          {
            font: 'Source Serif 4',
            size: 28,
            colour: '#1d1d24',
            align: 'center',
            spacing: 1,
            after: 4
          }
        ],
        cline: ['Contact line', { font: 'Source Serif 4', size: 10.5, colour: '#55555f', align: 'center', before: 6, after: 14 }],
        chead: [
          'Section heading',
          {
            font: 'Source Serif 4',
            size: 13,
            bold: true,
            colour: '#1d1d24',
            before: 14,
            after: 8
          }
        ],
        cjob: [
          'Job',
          {
            font: 'Source Serif 4',
            size: 11,
            bold: true,
            colour: '#1d1d24',
            before: 4,
            after: 1
          }
        ],
        cwhere: [
          'Employer',
          {
            font: 'Source Serif 4',
            size: 10.5,
            italic: true,
            colour: '#55555f',
            after: 4
          }
        ],
        ctext: ['Text', { font: 'Source Serif 4', size: 11, colour: '#2a2a32', spacing: 1.5, after: 8 }]
      },
      html: () => {
        const job = (name, when, where, text) => p('cjob', `${name}${tab}${when}`, { tabs: '648r' }) + p('cwhere', where) + p('ctext', text);
        const head = text => p('chead', text, { border: 'b 1 s 9a9aa5' });
        return (
          p('cname', 'Thomas Ellery') +
          p('cline', '12 Example Street, Adelaide SA 5000 | 0400 000 000 | thomas@example.com') +
          head('Summary') +
          p(
            'ctext',
            'Secondary teacher with twelve years in English and history. Known for calm classrooms, clear feedback and strong results for students who find reading hard.'
          ) +
          head('Experience') +
          job(
            'Head of English',
            '2021 to now',
            'Riverbend College, Adelaide',
            'Lead a team of nine teachers. Rewrote the reading program for years 7 and 8, which raised the average reading level by a full year.'
          ) +
          job(
            'English and history teacher',
            '2016 to 2021',
            'Saltmarsh High School, Port Pirie',
            'Taught classes from year 7 to year 12 and ran the debating club. Mentored five graduate teachers.'
          ) +
          job(
            'Graduate teacher',
            '2014 to 2016',
            'Saltmarsh High School, Port Pirie',
            'Taught English to years 7 to 9 and helped set up the homework centre.'
          ) +
          head('Education') +
          job('Master of Teaching', '2013', 'Your university', 'Thesis on helping older students become confident readers.') +
          job('Bachelor of Arts, English and history', '2011', 'Your university', 'First class honours.') +
          head('Skills') +
          p('ctext', 'Curriculum planning, student wellbeing, public speaking, first aid, and confident use of office software.') +
          head('Referees') +
          p('ctext', 'Names and phone numbers are available on request.')
        );
      }
    },
    {
      id: 'cover-letter',
      name: 'Cover letter',
      group: 'Resumes and letters',
      about: 'A one-page letter to send with a resume. It matches the Modern resume.',
      inside: ['Coloured band with your name', 'Four short paragraphs to rewrite', 'Matches the Modern resume'],
      words: 'job application letter',
      page: { margin: 'moderate' },
      styles: {
        lname: ['Name', { font: 'Archivo', size: 28, bold: true, colour: '#ffffff', align: 'center', spacing: 1.5, before: 6 }],
        lrole: ['Role', { font: 'Inter', size: 12, colour: '#bfe0de', align: 'center', after: 12 }],
        lmeta: ['Contact details', { font: 'Inter', size: 10, colour: '#ffffff', align: 'center', after: 12 }],
        lline: ['Address', { font: 'Inter', size: 10.5, colour: '#2b3635', spacing: 1.5 }],
        ltext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#2b3635',
            spacing: 1.5,
            after: 12
          }
        ],
        lsign: [
          'Signature',
          {
            font: 'Inter',
            size: 11,
            bold: true,
            colour: '#14504e',
            before: 26,
            after: 2
          }
        ]
      },
      html: () =>
        table(
          [100],
          [
            [
              cell(p('lname', 'Amelia Hartley') + p('lrole', 'Project manager') + p('lmeta', 'amelia@example.com | 0400 000 000 | Melbourne, Victoria'), {
                shade: '14504e'
              })
            ]
          ]
        ) +
        p('lline', '') +
        p('lline', '[Date]') +
        p('lline', '') +
        p('lline', 'Jordan Pike') +
        p('lline', 'Head of Projects, Example Company') +
        p('lline', '1 Example Road, Melbourne VIC 3000') +
        p('lline', '') +
        p('ltext', 'Dear Jordan,') +
        p(
          'ltext',
          'I am applying for the role of senior project manager that you advertised this week. I have spent nine years delivering public buildings, and the work your team is doing on local libraries is exactly where I want to be.'
        ) +
        p(
          'ltext',
          'In my current role I lead four teams and a yearly budget of $12 million. When I started, one job in three was finished late. I brought all suppliers into one weekly plan, and within a year late deliveries had fallen by a third.'
        ) +
        p(
          'ltext',
          'I would bring the same approach to your team: simple plans, early conversations and no surprises. My resume has more detail, and I am happy to share examples of my work.'
        ) +
        p('ltext', 'Thank you for your time. I hope we can talk soon.') +
        p('ltext', 'Kind regards,') +
        p('lsign', 'Amelia Hartley')
    },
    {
      id: 'business-letter',
      name: 'Business letter',
      group: 'Resumes and letters',
      about: 'A letterhead with your company name, the address of the person you write to, and a clear layout.',
      inside: ['Letterhead and contact details', 'Address, date and subject line', 'Page footer with your company details'],
      words: 'company letterhead formal',
      page: { margin: 'normal' },
      running: {
        footer: { left: 'Example Company Pty Ltd', right: 'example.com' }
      },
      styles: {
        bname: [
          'Company',
          {
            font: 'Archivo',
            size: 20,
            bold: true,
            colour: '#1f3f7d',
            spacing: 1,
            after: 2
          }
        ],
        btag: ['Company line', { font: 'Inter', size: 9.5, colour: '#5d6579', after: 0 }],
        bmeta: [
          'Contact details',
          {
            font: 'Inter',
            size: 9,
            colour: '#5d6579',
            align: 'right',
            after: 1
          }
        ],
        bline: ['Address', { font: 'Inter', size: 10.5, colour: '#262b38', spacing: 1.5 }],
        bsub: [
          'Subject',
          {
            font: 'Inter',
            size: 11.5,
            bold: true,
            colour: '#1f3f7d',
            before: 16,
            after: 12
          }
        ],
        btext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#262b38',
            spacing: 1.5,
            after: 12
          }
        ]
      },
      html: () =>
        table(
          [58, 42],
          [
            [
              cell(p('bname', 'Example Company') + p('btag', 'Design and engineering')),
              cell(p('bmeta', '1 Example Road, Sydney NSW 2000') + p('bmeta', '02 5550 0000') + p('bmeta', 'hello@example.com'))
            ]
          ]
        ) +
        p('bline', '', { border: 't 3 s 1f3f7d' }) +
        p('bline', '[Date]') +
        p('bline', '') +
        p('bline', 'Priya Nair') +
        p('bline', 'Operations Manager') +
        p('bline', 'Second Example Company') +
        p('bline', '24 Example Avenue, Sydney NSW 2000') +
        p('bsub', 'Your new service agreement from 1 July') +
        p('btext', 'Dear Priya,') +
        p(
          'btext',
          'Thank you for meeting with us last week. We are pleased to offer you a new service agreement for the next two years. It covers all three of your sites and keeps the price the same as this year.'
        ) +
        p(
          'btext',
          'The main changes are a faster response time of four hours and one person to call for every site. The full agreement is attached for you to read.'
        ) +
        p('btext', 'If you are happy with it, please sign and return one copy by the end of the month. Call me at any time if you have a question.') +
        p('btext', 'Yours sincerely,') +
        p('bline', '') +
        p('bline', '') +
        p('bline', '<strong>Daniel Moss</strong>') +
        p('bline', 'Account Director')
    },
    {
      id: 'business-report',
      name: 'Business report',
      group: 'Reports and proposals',
      about: 'A full report with a cover page, a summary, key figures, a table of results and next steps.',
      inside: ['Cover page', 'Summary with key figures', 'Table of results and next steps', 'Page numbers from page 2'],
      words: 'annual quarterly cover page',
      pictures: 3,
      page: { margin: 'normal' },
      running: {
        header: { left: 'Annual report' },
        footer: { right: 'Page {page} of {pages}' },
        firstDifferent: true
      },
      styles: {
        vgap: ['Space', { font: 'Inter', size: 40, spacing: 2 }],
        vkick: ['Cover line', { font: 'Inter', size: 12, bold: true, colour: '#b9cdf5', after: 16 }],
        vtitle: [
          'Cover title',
          {
            font: 'Archivo',
            size: 44,
            bold: true,
            colour: '#ffffff',
            spacing: 1,
            after: 18
          }
        ],
        vsub: [
          'Cover subtitle',
          {
            font: 'Inter',
            size: 15,
            colour: '#dbe6fb',
            spacing: 1.5
          }
        ],
        vmeta: ['Cover details', { font: 'Inter', size: 11, colour: '#ffffff', after: 4 }],
        vhead: [
          'Heading',
          {
            font: 'Archivo',
            size: 22,
            bold: true,
            colour: '#1f3f7d',
            before: 6,
            after: 12
          }
        ],
        vhead2: [
          'Small heading',
          {
            font: 'Archivo',
            size: 14,
            bold: true,
            colour: '#1f3f7d',
            before: 16,
            after: 8
          }
        ],
        vtext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#262b38',
            spacing: 1.5,
            after: 12
          }
        ],
        vnum: [
          'Key figure',
          {
            font: 'Archivo',
            size: 26,
            bold: true,
            colour: '#1f3f7d',
            align: 'center',
            spacing: 1,
            before: 10,
            after: 2
          }
        ],
        vlab: [
          'Key figure label',
          {
            font: 'Inter',
            size: 9.5,
            colour: '#4c566b',
            align: 'center',
            after: 10
          }
        ],
        vcell: ['Table text', { font: 'Inter', size: 10, after: 2 }]
      },
      html: () => {
        const c = text => p('vcell', text);
        return (
          table(
            [100],
            [
              [
                cell(
                  p('vgap', '').repeat(2) +
                    p('vkick', 'EXAMPLE COMPANY', { indent: 36 }) +
                    p('vtitle', 'Annual report', { indent: 36 }) +
                    p('vsub', 'What we did this year, what it achieved and where we go next', { indent: 36 }) +
                    p('vgap', '').repeat(4) +
                    p('vmeta', 'Prepared by [Your name]', { indent: 36 }) +
                    p('vmeta', '[Date]', { indent: 36 }) +
                    p('vmeta', '', { indent: 36 }),
                  { shade: '1f3f7d' }
                )
              ]
            ]
          ) +
          newPage +
          p('vhead', 'Summary') +
          p(
            'vtext',
            'This was a year of steady growth. Sales rose in every region, customers stayed with us for longer, and we opened a second office. This report explains the results and sets out three priorities for next year.'
          ) +
          table(
            [33, 34, 33],
            [
              [
                cell(p('vnum', '$4.2m') + p('vlab', 'Total sales, up 12%'), {
                  shade: 'e8effb'
                }),
                cell(p('vnum', '94%') + p('vlab', 'Customers who stayed'), {
                  shade: 'f1f1f4'
                }),
                cell(p('vnum', '38') + p('vlab', 'People on the team'), {
                  shade: 'e8effb'
                })
              ]
            ]
          ) +
          p('vhead2', 'What went well') +
          list([
            'The new online shop brought in a quarter of all sales.',
            'Support calls were answered in under two minutes.',
            'Waste from packaging fell by 18%.'
          ]) +
          p('vhead2', 'What we will do better') +
          list(['Deliveries to regional areas took too long in winter.', 'Staff told us they want clearer training plans.']) +
          p('vhead2', 'About this report') +
          p('vtext', 'All figures are for the twelve months to 30 June. Replace the sample figures and words with your own.') +
          newPage +
          p('vhead', 'Results by region') +
          p('vtext', 'Every region grew. The west grew fastest after the new office opened there in March.') +
          table(
            [34, 22, 22, 22],
            [
              headRow('Region', 'Last year', 'This year', 'Change'),
              [c('North'), c('$980,000'), c('$1,070,000'), c('+9%')],
              [c('South'), c('$1,240,000'), c('$1,350,000'), c('+9%')],
              [c('East'), c('$890,000'), c('$980,000'), c('+10%')],
              [c('West'), c('$640,000'), c('$800,000'), c('+25%')],
              [c('Total'), c('$3,750,000'), c('$4,200,000'), c('+12%')]
            ],
            { look: 'bands', hue: 'blue', parts: 'head total bands' }
          ) +
          p('vhead', 'Next steps') +
          table(
            [8, 92],
            [
              [
                cell(p('vnum', '1'), { shade: 'e8effb' }),
                p('vhead2', 'Faster regional delivery') + p('vtext', 'Open a small warehouse in the north by October.')
              ],
              [
                cell(p('vnum', '2'), { shade: 'e8effb' }),
                p('vhead2', 'A training plan for everyone') + p('vtext', 'Every person agrees on a plan with their manager by August.')
              ],
              [cell(p('vnum', '3'), { shade: 'e8effb' }), p('vhead2', 'Less packaging') + p('vtext', 'Move the ten most popular products to recycled boxes.')]
            ]
          )
        );
      }
    },
    {
      id: 'project-proposal',
      name: 'Project proposal',
      group: 'Reports and proposals',
      about: 'Explains a project to the people who decide: the problem, your plan, the schedule and the cost.',
      inside: ['Title band with the key facts', 'Problem, plan and benefits', 'Schedule and cost tables', 'Lines for approval'],
      words: 'pitch plan budget approval',
      pictures: 2,
      page: { margin: 'moderate' },
      running: { footer: { left: '{title}', right: 'Page {page}' } },
      styles: {
        ptitle: [
          'Title',
          {
            font: 'Archivo',
            size: 30,
            bold: true,
            colour: '#ffffff',
            spacing: 1,
            before: 14,
            after: 6
          }
        ],
        psub: ['Subtitle', { font: 'Inter', size: 12, colour: '#f1dcff', after: 14 }],
        plabel: [
          'Fact label',
          {
            font: 'Inter',
            size: 9,
            bold: true,
            colour: '#6a3fa0',
            before: 4,
            after: 1
          }
        ],
        pfact: ['Fact', { font: 'Inter', size: 10.5, colour: '#2a2433', after: 4 }],
        phead: [
          'Heading',
          {
            font: 'Archivo',
            size: 16,
            bold: true,
            colour: '#4d2a7a',
            before: 18,
            after: 8
          }
        ],
        ptext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#2a2433',
            spacing: 1.5,
            after: 10
          }
        ],
        pcell: ['Table text', { font: 'Inter', size: 10, after: 2 }]
      },
      html: () => {
        const c = text => p('pcell', text);
        const fact = (label, text) => cell(p('plabel', label) + p('pfact', text), { shade: 'f1eafa' });
        return (
          table([100], [[cell(p('ptitle', 'A new booking system') + p('psub', 'Project proposal for Example Community Centre'), { shade: '4d2a7a' })]]) +
          table([25, 25, 25, 25], [[fact('PREPARED BY', '[Your name]'), fact('DATE', '[Date]'), fact('COST', '$24,500'), fact('READY BY', '30 September')]]) +
          p('phead', 'The problem') +
          p(
            'ptext',
            'Room bookings are kept in a paper diary. Two or three times a month a room is booked twice, and nobody can see what is free without calling the front desk.'
          ) +
          p('phead', 'Our plan') +
          p('ptext', 'We will set up one shared calendar for all eight rooms. Staff can book in seconds, and the public can see what is free.') +
          list([
            'Set up the calendar and copy over every booking',
            'Train the front desk team in two short sessions',
            'Run both systems side by side for two weeks'
          ]) +
          p('phead', 'What it will bring') +
          list(['No more double bookings', 'About six hours of phone time saved every week', 'Clear numbers on how each room is used']) +
          newPage +
          p('phead', 'Schedule') +
          table(
            [14, 50, 18, 18],
            [
              headRow('Step', 'What happens', 'Start', 'End'),
              [c('1'), c('Agree on the details'), c('1 July'), c('12 July')],
              [c('2'), c('Set up and test'), c('15 July'), c('16 August')],
              [c('3'), c('Train the team'), c('19 August'), c('30 August')],
              [c('4'), c('Run side by side'), c('2 September'), c('13 September')],
              [c('5'), c('Open to the public'), c('16 September'), c('30 September')]
            ],
            { look: 'strong', hue: 'purple', parts: 'head' }
          ) +
          p('phead', 'Cost') +
          table(
            [64, 36],
            [
              headRow('Item', 'Amount'),
              [c('Set up and testing'), c('$14,000')],
              [c('Copying existing bookings'), c('$4,500')],
              [c('Training'), c('$3,000')],
              [c('Support for the first year'), c('$3,000')],
              [c('Total'), c('$24,500')]
            ],
            { look: 'light', hue: 'purple', parts: 'head total' }
          ) +
          p('phead', 'Approval') +
          p('ptext', 'Sign below to approve this proposal.') +
          p('ptext', '') +
          p('pfact', `Name and signature${tab}Date`, {
            border: 't 1 s 8a7a9e',
            tabs: '440l'
          })
        );
      }
    },
    {
      id: 'meeting-minutes',
      name: 'Meeting minutes',
      group: 'Reports and proposals',
      about: 'A record of who came, what was decided and who does what by when.',
      inside: ['Meeting facts at the top', 'Topics with the decision for each', 'Table of actions with names and dates'],
      words: 'agenda notes actions',
      page: { margin: 'moderate' },
      styles: {
        mtitle: [
          'Title',
          {
            font: 'Archivo',
            size: 26,
            bold: true,
            colour: '#1d4a2c',
            spacing: 1,
            after: 4
          }
        ],
        msub: ['Subtitle', { font: 'Inter', size: 11, colour: '#55655b', after: 14 }],
        mlab: ['Fact label', { font: 'Inter', size: 10, bold: true, colour: '#23713c', after: 3 }],
        mtext: ['Text', { font: 'Inter', size: 10.5, colour: '#24302a', spacing: 1.5, after: 4 }],
        mhead: [
          'Heading',
          {
            font: 'Archivo',
            size: 15,
            bold: true,
            colour: '#1d4a2c',
            before: 16,
            after: 6
          }
        ],
        mdone: ['Decision', { font: 'Inter', size: 10.5, colour: '#1d4a2c', spacing: 1.5, before: 6, after: 8 }]
      },
      html: () => {
        const c = text => p('mtext', text);
        const fact = (label, text) => [cell(p('mlab', label), { shade: 'e6f4ea' }), c(text)];
        const decision = text =>
          p('mdone', `<strong>Decision:</strong> ${text}`, {
            shade: 'e6f4ea',
            border: 'l 4 s 23713c'
          });
        return (
          p('mtitle', 'Meeting minutes') +
          p('msub', 'Monthly team meeting', { border: 'b 2 s 23713c' }) +
          table(
            [22, 78],
            [
              fact('Date and time', '[Date], 10:00 am to 11:00 am'),
              fact('Place', 'Meeting room 2'),
              fact('Present', 'Ana Ruiz, Ben Cole, Mei Tan, Oscar Lund'),
              fact('Apologies', 'Grace Webb'),
              fact('Minutes by', 'Mei Tan')
            ],
            {
              look: 'rows',
              hue: 'green'
            }
          ) +
          p('mhead', '1. Results for last month') +
          c('Ben went through the figures. Sales were 6% above the plan. Two large orders moved to this month.') +
          decision('Keep the plan for the quarter as it is.') +
          p('mhead', '2. Open day in spring') +
          c('Ana showed three possible dates. Most of the team prefers a Saturday so that families can come.') +
          decision('Hold the open day on the second Saturday of October.') +
          p('mhead', 'Actions') +
          table(
            [54, 24, 22],
            [
              headRow('What', 'Who', 'By when'),
              [c('Book the hall and the tables'), c('Ana Ruiz'), c('Friday 12 July')],
              [c('Ask three suppliers for a price'), c('Ben Cole'), c('Monday 15 July')],
              [c('Write the invitation'), c('Mei Tan'), c('Monday 22 July')],
              [c('Update the website'), c('Oscar Lund'), c('Friday 26 July')]
            ],
            { look: 'strong', hue: 'green', parts: 'head' }
          ) +
          p('mhead', 'Next meeting') +
          c('The first Tuesday of next month at 10:00 am, in meeting room 2.')
        );
      }
    },
    {
      id: 'invoice',
      name: 'Invoice',
      group: 'Business',
      about: 'Ask to be paid. The table has room for your items, GST and the total.',
      inside: ['Invoice number and due date', 'Items with quantity, price and amount', 'Subtotal, GST and total', 'How to pay'],
      words: 'bill tax payment gst',
      page: { margin: 'moderate' },
      styles: {
        ibig: [
          'Invoice title',
          {
            font: 'Archivo',
            size: 34,
            bold: true,
            colour: '#b3450f',
            spacing: 1,
            after: 2
          }
        ],
        ifrom: [
          'Company',
          {
            font: 'Archivo',
            size: 15,
            bold: true,
            colour: '#2d221c',
            align: 'right',
            after: 2
          }
        ],
        imeta: [
          'Company details',
          {
            font: 'Inter',
            size: 9.5,
            colour: '#6b5d55',
            align: 'right',
            after: 1
          }
        ],
        ilab: [
          'Label',
          {
            font: 'Inter',
            size: 9,
            bold: true,
            colour: '#b3450f',
            before: 6,
            after: 2
          }
        ],
        itext: ['Text', { font: 'Inter', size: 10.5, colour: '#2d221c', after: 2 }],
        iright: [
          'Amount',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#2d221c',
            align: 'right',
            after: 2
          }
        ],
        itot: [
          'Total',
          {
            font: 'Archivo',
            size: 15,
            bold: true,
            colour: '#ffffff',
            align: 'right',
            before: 5,
            after: 5
          }
        ],
        inote: [
          'Note',
          {
            font: 'Inter',
            size: 10,
            colour: '#6b5d55',
            spacing: 1.5,
            after: 6
          }
        ]
      },
      html: () => {
        const c = text => p('itext', text);
        const r = text => p('iright', text);

        return (
          table(
            [50, 50],
            [
              [
                p('ibig', 'Invoice') + c('Number 1001'),
                p('ifrom', 'Example Company') +
                  p('imeta', 'ABN 00 000 000 000') +
                  p('imeta', '1 Example Road, Brisbane QLD 4000') +
                  p('imeta', 'accounts@example.com')
              ]
            ]
          ) +
          c('') +
          table(
            [46, 27, 27],
            [
              [
                cell(p('ilab', 'BILL TO') + c('<strong>Customer name</strong>') + c('24 Example Avenue') + c('Brisbane QLD 4000') + c(''), { shade: 'fdebe1' }),
                cell(p('ilab', 'INVOICE DATE') + c('[Date]') + c(''), {
                  shade: 'fdebe1'
                }),
                cell(p('ilab', 'DUE DATE') + c('[Date]') + c(''), {
                  shade: 'fdebe1'
                })
              ]
            ]
          ) +
          c('') +
          table(
            [46, 14, 20, 20],
            [
              headRow('Item', '>Quantity', '>Price', '>Amount'),
              [c('Garden design, first plan'), r('1'), r('$650.00'), r('$650.00')],
              [c('Planting, per hour'), r('12'), r('$65.00'), r('$780.00')],
              [c('Native plants'), r('24'), r('$14.50'), r('$348.00')],
              [c('Delivery'), r('1'), r('$45.00'), r('$45.00')]
            ],
            { look: 'strong', hue: 'orange', parts: 'head' }
          ) +
          table(
            [60, 20, 20],
            [
              ['', r('Subtotal'), r('$1,823.00')],
              ['', r('GST 10%'), r('$182.30')],
              ['', cell(p('itot', 'Total'), { shade: 'b3450f' }), cell(p('itot', '$2,005.30'), { shade: 'b3450f' })]
            ]
          ) +
          p('ilab', 'HOW TO PAY') +
          p(
            'inote',
            'Please pay by bank transfer within 14 days and use the invoice number as the reference.<br>Account name: Example Company | BSB: 000-000 | Account number: 0000 0000'
          ) +
          p('inote', 'Thank you for your business.', { border: 't 1 s ecac8a' })
        );
      }
    },
    {
      id: 'quote',
      name: 'Quote',
      group: 'Business',
      about: 'Give a customer a price before the work starts, with what is included and how long it is valid.',
      inside: ['Quote number and end date', 'What is included and what is not', 'Price table and a line to accept'],
      words: 'estimate price offer',
      page: { margin: 'moderate' },
      styles: {
        qbig: [
          'Quote title',
          {
            font: 'Archivo',
            size: 30,
            bold: true,
            colour: '#ffffff',
            spacing: 1,
            before: 12,
            after: 2
          }
        ],
        qsub: ['Quote line', { font: 'Inter', size: 11, colour: '#d5efee', before: 4, after: 14 }],
        qmeta: ['Company details', { font: 'Inter', size: 10, colour: '#ffffff', after: 12 }],
        qhead: [
          'Heading',
          {
            font: 'Archivo',
            size: 14,
            bold: true,
            colour: '#14504e',
            before: 16,
            after: 6
          }
        ],
        qtext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#22302f',
            spacing: 1.15,
            after: 4
          }
        ],
        qright: [
          'Amount',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#22302f',
            align: 'right',
            after: 4
          }
        ]
      },
      html: () => {
        const c = text => p('qtext', text);
        const r = text => p('qright', text);
        return (
          table(
            [100],
            [
              [
                cell(
                  p('qbig', 'Quote') +
                    p('qsub', 'Number Q-204 | Valid until [Date]') +
                    p('qmeta', '<strong>Example Company</strong> | 0400 000 000 | hello@example.com'),
                  { shade: '14706e' }
                )
              ]
            ]
          ) +
          p('qhead', 'For') +
          c('Customer name, 24 Example Avenue, Perth WA 6000') +
          p('qhead', 'The job') +
          c('Paint the living room, hall and two bedrooms. Two coats of washable paint in colours you choose.') +
          p('qhead', 'Price') +
          table(
            [70, 30],
            [
              headRow('Item', '>Amount'),
              [c('Preparing and filling walls'), r('$480.00')],
              [c('Painting four rooms, two coats'), r('$2,150.00')],
              [c('Paint and materials'), r('$520.00')],
              [c('GST 10%'), r('$315.00')],
              [c('Total'), r('$3,465.00')]
            ],
            { look: 'bands', hue: 'teal', parts: 'head total bands' }
          ) +
          table(
            [50, 50],
            [
              [
                p('qhead', 'Included') + list(['Moving and covering furniture', 'Cleaning up every day', 'A two-year promise on our work']),
                p('qhead', 'Not included') + list(['Ceilings and window frames', 'Repairs to damaged plaster'])
              ]
            ]
          ) +
          p('qhead', 'To accept this quote') +
          c('Sign below and send this page back. We can start within two weeks.') +
          c('') +
          c('') +
          p('qtext', `Name and signature${tab}Date`, {
            border: 't 1 s 8cc4c1',
            tabs: '440l'
          })
        );
      }
    },
    {
      id: 'newsletter',
      name: 'Newsletter',
      group: 'Business',
      about: 'Share news with customers, a club or a school. A large heading, a main story and shorter ones beside it.',
      inside: ['Masthead with issue and date', 'Main story with a pull quote', 'Side column with dates and contacts'],
      words: 'news club school community',
      page: { margin: 'narrow' },
      styles: {
        nmast: ['Masthead', { font: 'Playfair Display', size: 44, bold: true, colour: '#23231f', align: 'center', spacing: 1.5 }],
        nline: ['Issue line', { font: 'Inter', size: 9.5, colour: '#55554d', align: 'center', before: 10, after: 20 }],
        nhead: [
          'Main heading',
          {
            font: 'Playfair Display',
            size: 25,
            bold: true,
            colour: '#8a5a00',
            spacing: 1,
            after: 8
          }
        ],
        nhead2: [
          'Story heading',
          {
            font: 'Playfair Display',
            size: 15,
            bold: true,
            colour: '#23231f',
            before: 12,
            after: 5
          }
        ],
        ntext: ['Text', { font: 'Source Serif 4', size: 12, colour: '#2b2b26', spacing: 1.5, after: 10 }],
        nquote: [
          'Quote',
          {
            font: 'Playfair Display',
            size: 16,
            italic: true,
            colour: '#8a5a00',
            align: 'center',
            before: 10,
            after: 12
          }
        ],
        nside: [
          'Side heading',
          {
            font: 'Inter',
            size: 10.5,
            bold: true,
            colour: '#8a5a00',
            before: 12,
            after: 4
          }
        ],
        nnote: ['Side text', { font: 'Inter', size: 10, colour: '#3b3b33', spacing: 1.5, after: 10 }]
      },
      html: () =>
        p('nmast', 'The Riverside News', { border: 't 4 s 8a5a00' }) +
        p('nline', 'ISSUE 12 | [MONTH AND YEAR] | NEWS FROM OUR NEIGHBOURHOOD', { border: 'tb 1 s dfbd78' }) +
        table(
          [66, 34],
          [
            [
              cell(
                p('nhead', 'The garden is open again') +
                  p(
                    'ntext',
                    'After three months of digging, planting and a good deal of rain, our community garden is ready. More than sixty volunteers helped to build twenty new beds, a shed and a long table for shared lunches.'
                  ) +
                  p(
                    'ntext',
                    'Every bed now has its own tap, and the paths are wide enough for wheelchairs and prams. The first harvest of herbs was handed out last Sunday.'
                  ) +
                  p('nquote', '“I came to plant one tomato and met the whole street.”', { border: 'tb 1 s dfbd78' }) +
                  p(
                    'ntext',
                    'There are still four free beds. Write to the garden team if you would like one, or come along on any Sunday morning and say hello.'
                  ) +
                  p('nhead2', 'A new bus stop on Mill Road') +
                  p('ntext', 'The council has agreed to add a stop outside the library. Buses will start using it at the beginning of next month.') +
                  p('nhead2', 'Thank you to our readers') +
                  p('ntext', 'Your letters and photos make this newsletter. Please keep sending them.')
              ),
              cell(
                p('nside', 'WHAT IS ON') +
                  p('nnote', '<strong>Saturday 6</strong><br>Book swap at the library, 10 am') +
                  p('nnote', '<strong>Sunday 14</strong><br>Garden lunch, bring a plate') +
                  p('nnote', '<strong>Friday 19</strong><br>Film night in the hall, 7 pm') +
                  p('nnote', '<strong>Saturday 27</strong><br>Repair café, 9 am to noon') +
                  p('nside', 'HELP WANTED') +
                  p('nnote', 'We need two drivers for the food run on Thursdays. Call Rosa on 0400 000 000.') +
                  p('nside', 'RECIPE OF THE MONTH') +
                  p('nnote', 'Roast pumpkin soup with sage. Roast the pumpkin first, then add stock, cream and a little nutmeg.') +
                  p('nside', 'CONTACT US') +
                  p('nnote', 'news@example.com<br>Riverside Hall, 8 Example Street') +
                  p('nnote', ''),
                { shade: 'fff3d6' }
              )
            ]
          ]
        )
    },
    {
      id: 'essay',
      name: 'Essay',
      group: 'School and study',
      about: 'The usual layout for school and university: double spacing, page numbers and a list of references.',
      inside: ['Your name, teacher, subject and date', 'Double spacing and page numbers', 'References on their own page'],
      words: 'assignment university paper references',
      pictures: 2,
      page: { margin: 'normal' },
      running: { header: { right: 'Surname {page}' } },
      styles: {
        emeta: [
          'Details',
          {
            font: 'Source Serif 4',
            size: 12,
            colour: '#111114',
            spacing: 2,
            after: 0
          }
        ],
        etitle: [
          'Essay title',
          {
            font: 'Source Serif 4',
            size: 14,
            bold: true,
            colour: '#111114',
            align: 'center',
            spacing: 2,
            before: 8,
            after: 4
          }
        ],
        etext: [
          'Essay text',
          {
            font: 'Source Serif 4',
            size: 12,
            colour: '#111114',
            spacing: 2,
            after: 6
          }
        ]
      },
      html: () =>
        p('emeta', 'Your name') +
        p('emeta', 'Teacher or lecturer') +
        p('emeta', 'Subject') +
        p('emeta', '[Date]') +
        p('etitle', 'The title of your essay') +
        p(
          'etext',
          'Start with a sentence that makes the reader curious. Then explain the topic in two or three sentences, and finish the introduction with your main point, so the reader knows what you will show.'
        ) +
        p(
          'etext',
          'Give each paragraph one idea. Begin with the idea, add a fact or a quote that supports it, and explain in your own words why it matters. Name the source in brackets, like this (Smith, 2024).'
        ) +
        p(
          'etext',
          'Use the next paragraphs for your other points. Put the strongest one last. If someone could disagree with you, say so and answer them fairly.'
        ) +
        p('etext', 'End by returning to your main point. Do not add new facts here. Tell the reader what your points mean when they are put together.') +
        newPage +
        p('etitle', 'References') +
        p('etext', 'Smith, J. (2024). <em>The title of a book</em>. Name of the publisher.') +
        p('etext', 'Lee, A., &amp; Brown, C. (2023). The title of an article. <em>Name of the Journal, 12</em>(3), 45–67.')
    },
    {
      id: 'lesson-plan',
      name: 'Lesson plan',
      group: 'School and study',
      about: 'Plan one lesson on one page: goals, materials, steps with times, and how you check what was learned.',
      inside: ['Class, subject and length', 'Goals and materials side by side', 'Steps with minutes', 'Room for notes afterwards'],
      words: 'teacher class school',
      page: { margin: 'moderate' },
      styles: {
        stitle: [
          'Title',
          {
            font: 'Archivo',
            size: 25,
            bold: true,
            colour: '#ffffff',
            spacing: 1,
            before: 10,
            after: 2
          }
        ],
        ssub: ['Subtitle', { font: 'Inter', size: 11, colour: '#dbe6fb', after: 10 }],
        slab: ['Label', { font: 'Inter', size: 10, bold: true, colour: '#2b57a7', after: 3 }],
        stext: [
          'Text',
          {
            font: 'Inter',
            size: 10.5,
            colour: '#22293a',
            spacing: 1.15,
            after: 5
          }
        ],
        shead: [
          'Heading',
          {
            font: 'Archivo',
            size: 14,
            bold: true,
            colour: '#1f3f7d',
            before: 14,
            after: 6
          }
        ]
      },
      html: () => {
        const c = text => p('stext', text);
        const fact = (label, text) => cell(p('slab', label) + c(text), { shade: 'e8effb' });
        return (
          table([100], [[cell(p('stitle', 'Why do boats float?') + p('ssub', 'Lesson plan'), { shade: '2b57a7' })]]) +
          table([25, 25, 25, 25], [[fact('Teacher', '[Your name]'), fact('Class', 'Year 5'), fact('Subject', 'Science'), fact('Length', '60 minutes')]]) +
          table(
            [50, 50],
            [
              [
                p('shead', 'Goals') + list(['Explain why some things float', 'Test an idea and write down the result', 'Work well in a small group']),
                p('shead', 'Materials') + list(['Six tubs of water and towels', 'Modelling clay, corks and coins', 'One worksheet for each student'])
              ]
            ]
          ) +
          p('shead', 'Steps') +
          table(
            [16, 24, 60],
            [
              headRow('Minutes', 'Part', 'What we do'),
              [c('0 to 10'), c('Warm-up'), c('Show a coin sinking and a ship in a photo. Ask: how can this be?')],
              [c('10 to 20'), c('Explain'), c('Draw how water pushes up on a wide shape.')],
              [c('20 to 45'), c('Try it'), c('Groups shape clay into boats and count how many coins they carry.')],
              [c('45 to 55'), c('Share'), c('Each group shows its best boat and says why it worked.')],
              [c('55 to 60'), c('Finish'), c('Write one sentence: boats float because…')]
            ],
            { look: 'strong', hue: 'blue', parts: 'head' }
          ) +
          p('shead', 'How I check what was learned') +
          c('Read the last sentence on each worksheet. Students who are unsure get a second try tomorrow morning.') +
          p('shead', 'Notes after the lesson') +
          c('') +
          p('stext', '', { border: 't 1 o 9db6e2' }) +
          p('stext', '', { border: 't 1 o 9db6e2' })
        );
      }
    },
    {
      id: 'event-flyer',
      name: 'Event flyer',
      group: 'Home and events',
      about: 'A bold, one-page flyer to print or hang up: what is on, when, where and how to join.',
      inside: ['Large heading on a strong colour', 'Date, time and place in three boxes', 'Program and contact details'],
      words: 'poster party market invitation',
      page: { margin: 'narrow' },
      border: 'none',
      styles: {
        fkick: [
          'Small line',
          {
            font: 'Inter',
            size: 13,
            bold: true,
            colour: '#ffd9a8',
            align: 'center',
            before: 46,
            after: 10
          }
        ],
        fbig: [
          'Flyer title',
          {
            font: 'Archivo',
            size: 62,
            bold: true,
            colour: '#ffffff',
            align: 'center',
            spacing: 1,
            after: 14
          }
        ],
        fsub: [
          'Flyer line',
          {
            font: 'Inter',
            size: 15,
            colour: '#ffffff',
            align: 'center',
            spacing: 1.15,
            after: 48
          }
        ],
        flab: [
          'Box label',
          {
            font: 'Inter',
            size: 10,
            bold: true,
            colour: '#7a2d08',
            align: 'center',
            before: 14,
            after: 3
          }
        ],
        fval: [
          'Box text',
          {
            font: 'Archivo',
            size: 17,
            bold: true,
            colour: '#33160a',
            align: 'center',
            spacing: 1.15,
            after: 14
          }
        ],
        fhead: [
          'Heading',
          {
            font: 'Archivo',
            size: 20,
            bold: true,
            colour: '#b3450f',
            align: 'center',
            before: 26,
            after: 12
          }
        ],
        ftext: [
          'Text',
          {
            font: 'Inter',
            size: 13,
            colour: '#33160a',
            align: 'center',
            spacing: 1.5,
            after: 6
          }
        ],
        ffoot: [
          'Last line',
          {
            font: 'Inter',
            size: 12,
            bold: true,
            colour: '#ffffff',
            align: 'center',
            before: 14,
            after: 14
          }
        ]
      },
      html: () => {
        const fact = (label, text, shade) => cell(p('flab', label) + p('fval', text), { shade });
        return (
          table(
            [100],
            [
              [
                cell(
                  p('fkick', 'EVERYONE IS WELCOME') + p('fbig', 'Summer<br>street market') + p('fsub', 'Food, music and handmade things from your neighbours'),
                  { shade: 'b3450f' }
                )
              ]
            ]
          ) +
          table(
            [33, 34, 33],
            [[fact('WHEN', 'Saturday<br>14 February', 'ffe2c2'), fact('TIME', '9 am<br>to 3 pm', 'ffd09b'), fact('WHERE', 'Harbour<br>Square', 'ffe2c2')]]
          ) +
          p('fhead', 'What to look forward to') +
          p('ftext', 'Forty stalls with food, plants, clothes and toys') +
          p('ftext', 'Live music from 11 am') +
          p('ftext', 'Face painting and a treasure hunt for children') +
          p('ftext', 'Coffee and breakfast rolls from 8:30 am') +
          p('fhead', 'Would you like a stall?') +
          p('ftext', 'Stalls cost $30 and include a table and two chairs.<br>Write to market@example.com before 1 February.') +
          p('ftext', '') +
          table([100], [[cell(p('ffoot', 'Free entry | Dogs on a lead are welcome | Held under cover if it rains'), { shade: '33160a' })]])
        );
      }
    },
    {
      id: 'invitation',
      name: 'Invitation',
      group: 'Home and events',
      about: 'An elegant invitation for a wedding, a birthday or a dinner.',
      inside: ['Classic lettering in the middle of the page', 'Date, time and place', 'How to reply'],
      words: 'wedding birthday party dinner rsvp',
      page: { margin: 'normal' },
      colour: 'warm',
      border: 'double',
      styles: {
        wsmall: [
          'Small line',
          {
            font: 'Source Serif 4',
            size: 13,
            colour: '#6d5a3a',
            align: 'center',
            spacing: 1.5,
            after: 10
          }
        ],
        wtop: [
          'First line',
          {
            font: 'Source Serif 4',
            size: 13,
            colour: '#6d5a3a',
            align: 'center',
            before: 96,
            after: 34
          }
        ],
        wname: [
          'Names',
          {
            font: 'Playfair Display',
            size: 46,
            colour: '#3d2f17',
            align: 'center',
            spacing: 1,
            after: 6
          }
        ],
        wand: [
          'And',
          {
            font: 'Playfair Display',
            size: 24,
            italic: true,
            colour: '#a07a35',
            align: 'center',
            after: 6
          }
        ],
        wdate: [
          'Date',
          {
            font: 'Playfair Display',
            size: 20,
            colour: '#3d2f17',
            align: 'center',
            before: 24,
            after: 6
          }
        ],
        wreply: [
          'Reply',
          {
            font: 'Source Serif 4',
            size: 12,
            italic: true,
            colour: '#6d5a3a',
            align: 'center',
            before: 18,
            after: 6
          }
        ]
      },
      html: () =>
        p('wtop', 'TOGETHER WITH THEIR FAMILIES') +
        p('wname', 'Eleanor Shaw') +
        p('wand', 'and') +
        p('wname', 'James Okafor') +
        p('wsmall', '') +
        p('wsmall', 'invite you to celebrate their wedding') +
        p('wdate', 'Saturday, the eighth of May', { border: 't 1 s cdb27c' }) +
        p('wsmall', 'at three o’clock in the afternoon') +
        p('wdate', 'The Old Orchard') +
        p('wsmall', '14 Example Lane, Hobart', { border: 'b 1 s cdb27c' }) +
        p('wsmall', '') +
        p('wsmall', 'Dinner and dancing to follow') +
        p('wreply', 'Please reply by the first of April to eleanor@example.com')
    },
    {
      id: 'recipe',
      name: 'Recipe',
      group: 'Home and events',
      about: 'Keep a family recipe on one page, with the ingredients next to the steps.',
      inside: ['Time, servings and level at the top', 'Ingredients beside the numbered steps', 'Room for tips'],
      words: 'cook food kitchen',
      page: { margin: 'moderate' },
      styles: {
        ktitle: [
          'Title',
          {
            font: 'Playfair Display',
            size: 34,
            bold: true,
            colour: '#7c1f1f',
            spacing: 1,
            after: 6
          }
        ],
        ksub: [
          'Subtitle',
          {
            font: 'Source Serif 4',
            size: 12.5,
            italic: true,
            colour: '#6b5552',
            after: 14
          }
        ],
        klab: [
          'Label',
          {
            font: 'Inter',
            size: 9,
            bold: true,
            colour: '#a52a2a',
            align: 'center',
            before: 7,
            after: 1
          }
        ],
        kval: [
          'Fact',
          {
            font: 'Inter',
            size: 12,
            bold: true,
            colour: '#33201f',
            align: 'center',
            after: 7
          }
        ],
        khead: [
          'Heading',
          {
            font: 'Playfair Display',
            size: 17,
            bold: true,
            colour: '#7c1f1f',
            before: 10,
            after: 8
          }
        ],
        ktext: [
          'Text',
          {
            font: 'Source Serif 4',
            size: 11.5,
            colour: '#33201f',
            spacing: 1.5,
            after: 6
          }
        ]
      },
      html: () => {
        const fact = (label, text) => cell(p('klab', label) + p('kval', text), { shade: 'fbe9e9' });
        return (
          p('ktitle', 'Lemon and poppy seed cake') +
          p('ksub', 'Light, sharp and even better the next day') +
          table([25, 25, 25, 25], [[fact('PREPARE', '20 minutes'), fact('BAKE', '45 minutes'), fact('SERVES', '10 people'), fact('LEVEL', 'Easy')]]) +
          table(
            [38, 62],
            [
              [
                p('khead', 'Ingredients') +
                  list([
                    '200 g soft butter',
                    '200 g sugar',
                    '4 eggs',
                    '2 lemons',
                    '220 g self-raising flour',
                    '30 g poppy seeds',
                    '80 ml milk',
                    '150 g icing sugar'
                  ]),
                p('khead', 'Steps') +
                  list(
                    [
                      'Heat the oven to 170 °C and line a loaf tin with baking paper.',
                      'Beat the butter and sugar until pale and fluffy. This takes about five minutes.',
                      'Add the eggs one at a time, then the grated peel of both lemons.',
                      'Fold in the flour and poppy seeds, then the milk.',
                      'Bake for 45 minutes. A skewer should come out clean.',
                      'Mix the icing sugar with the juice of one lemon and pour it over the cake once it is cool.'
                    ],
                    'ol'
                  )
              ]
            ]
          ) +
          p('khead', 'Tips', { border: 't 1 s e0a0a0' }) +
          p('ktext', 'Wrap the cake well and it keeps for four days. Orange works just as well as lemon.')
        );
      }
    },
    {
      id: 'weekly-planner',
      name: 'Weekly planner',
      group: 'Home and events',
      about: 'See the whole week on one sideways page, with room for goals, meals and things to do.',
      inside: ['Seven days side by side', 'Goals, to-do and meals', 'Made for printing on A4, sideways'],
      words: 'calendar schedule week diary',
      page: { margin: 'narrow', orientation: 'landscape' },
      styles: {
        ytitle: [
          'Title',
          {
            font: 'Archivo',
            size: 26,
            bold: true,
            colour: '#4d2a7a',
            spacing: 1,
            after: 2
          }
        ],
        ysub: ['Subtitle', { font: 'Inter', size: 11, colour: '#6b6078', after: 10 }],
        yday: [
          'Day',
          {
            font: 'Archivo',
            size: 11,
            bold: true,
            colour: '#ffffff',
            align: 'center',
            before: 4,
            after: 4
          }
        ],
        ynote: [
          'Text',
          {
            font: 'Inter',
            size: 10,
            colour: '#2a2433',
            spacing: 1.5,
            after: 8
          }
        ],
        yhead: [
          'Heading',
          {
            font: 'Archivo',
            size: 12,
            bold: true,
            colour: '#4d2a7a',
            before: 6,
            after: 6
          }
        ]
      },
      html: () => {
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        const first = ['Gym at 7 am', 'Dentist, 2 pm', '', 'Team lunch', '', 'Market', 'Call Mum'];
        const day = words => p('ynote', words) + p('ynote', '').repeat(8);
        const lines = p('ynote', '', { border: 'b 1 o bfa5dd' });
        return (
          p('ytitle', 'My week') +
          p('ysub', 'Week of [Date]') +
          table(
            [14.3, 14.3, 14.3, 14.3, 14.3, 14.3, 14.2],
            [
              days.map((name, at) => cell(p('yday', name), { shade: at > 4 ? '8a63bd' : '4d2a7a' })),
              first.map((words, at) => cell(day(words), { shade: at > 4 ? 'f1eafa' : undefined }))
            ],
            { look: 'boxed', hue: 'purple' }
          ) +
          table(
            [33, 34, 33],
            [[p('yhead', 'Goals for this week') + lines.repeat(3), p('yhead', 'To do') + lines.repeat(3), p('yhead', 'Meals') + lines.repeat(3)]]
          )
        );
      }
    },
    {
      id: 'creative-resume',
      name: 'Creative resume',
      group: 'Resumes and letters',
      about: 'A bright resume with a wide coloured heading and two columns. Good for design, media, events and shops.',
      inside: ['Large name on a warm colour', 'Experience beside skills and tools', 'Fits on one page'],
      words: 'cv curriculum vitae colourful designer job application',
      page: { margin: 'narrow' },
      styles: {
        gname: ['Name', { font: 'Playfair Display', size: 40, bold: true, colour: '#ffffff', spacing: 1, before: 22, after: 4 }],
        grole: ['Role', { font: 'Inter', size: 13, colour: '#ffe4dc', after: 10 }],
        gmeta: ['Contact details', { font: 'Inter', size: 10, colour: '#ffffff', after: 20 }],
        ghead: ['Section heading', { font: 'Playfair Display', size: 17, bold: true, colour: '#b83a26', before: 16, after: 8 }],
        gjob: ['Job', { font: 'Inter', size: 11, bold: true, colour: '#2f2320', before: 8, after: 2 }],
        gwhen: ['Place and time', { font: 'Inter', size: 9.5, colour: '#8a625a', after: 4 }],
        gtext: ['Text', { font: 'Inter', size: 10, colour: '#3a2d2a', spacing: 1.5, after: 8 }]
      },
      html: () => {
        const job = (name, when, words) => p('gjob', name) + p('gwhen', when) + p('gtext', words);
        return (
          table(
            [100],
            [
              [
                cell(p('gname', 'Lucia Moretti') + p('grole', 'Graphic designer and illustrator') + p('gmeta', 'lucia@example.com | 0400 000 000 | example.com/lucia'), {
                  shade: 'c8452f'
                })
              ]
            ]
          ) +
          table(
            [62, 3, 35],
            [
              [
                cell(
                  p('ghead', 'Hello') +
                    p('gtext', 'I make brands, books and posters that people remember. I listen first, sketch by hand and keep every deadline.') +
                    p('ghead', 'Experience') +
                    job('Senior designer', 'Paper Lantern Studio, Fremantle | 2022 to now', 'Lead the look of twelve brands, from the first sketch to the sign above the door.') +
                    job('Designer', 'City Festival, Perth | 2019 to 2022', 'Designed three festivals: posters, tickets, maps and a stage 20 metres wide.') +
                    job('Junior designer', 'Bright Print, Perth | 2017 to 2019', 'Prepared more than 400 jobs for print without a single reprint.') +
                    p('ghead', 'Education') +
                    job('Bachelor of Design', 'Your university | 2014 to 2016', 'Final project shown at the state library.')
                ),
                '',
                cell(
                  p('ghead', 'What I do best') +
                    list(['Brands and logos', 'Books and magazines', 'Illustration', 'Signs and exhibitions']) +
                    p('ghead', 'Tools') +
                    p('gtext', 'Pencil and ink, vector drawing, page layout, photo editing') +
                    p('ghead', 'Languages') +
                    p('gtext', 'English and Italian') +
                    p('ghead', 'Awards') +
                    p('gtext', 'Poster of the year, 2023<br>Young designer prize, 2020') +
                    p('ghead', 'Away from work') +
                    p('gtext', 'Printmaking, swimming in the sea and cooking for too many people'),
                  { shade: 'fdf0ec' }
                )
              ]
            ]
          )
        );
      }
    },
    {
      id: 'meeting-agenda',
      name: 'Meeting agenda',
      group: 'Reports and proposals',
      about: 'Send it before the meeting, so everyone knows what is talked about, for how long and who leads.',
      inside: ['Date, place and people at the top', 'Topics with a time and a name', 'What to bring and room for notes'],
      words: 'schedule topics minutes board',
      page: { margin: 'moderate' },
      styles: {
        atitle: ['Title', { font: 'Archivo', size: 30, bold: true, colour: '#8a4b08', spacing: 1, after: 3 }],
        asub: ['Subtitle', { font: 'Inter', size: 12, colour: '#6f6254', after: 14 }],
        alab: ['Label', { font: 'Inter', size: 9, bold: true, colour: '#8a4b08', before: 7, after: 2 }],
        aval: ['Fact', { font: 'Inter', size: 11, bold: true, colour: '#33291d', after: 7 }],
        ahead: ['Heading', { font: 'Archivo', size: 15, bold: true, colour: '#8a4b08', before: 18, after: 8 }],
        atext: ['Text', { font: 'Inter', size: 10.5, colour: '#33291d', spacing: 1.5, after: 4 }]
      },
      html: () => {
        const c = text => p('atext', text);
        const fact = (label, text) => cell(p('alab', label) + p('aval', text), { shade: 'fdf1df' });
        return (
          p('atitle', 'Meeting agenda') +
          p('asub', 'Planning the spring program', { border: 'b 2 s d98a1f' }) +
          table([30, 25, 45], [[fact('DATE', '[Date]'), fact('TIME', '2 pm to 3 pm'), fact('PLACE', 'Meeting room 1')]]) +
          p('ahead', 'What we want to leave with') +
          c('A list of six events, with a name and a budget beside each one.') +
          p('ahead', 'Topics') +
          table(
            [16, 46, 20, 18],
            [
              headRow('Time', 'Topic', 'Led by', 'Minutes'),
              [c('2:00'), c('Welcome and last actions'), c('Mei Tan'), c('5')],
              [c('2:05'), c('What people liked last year'), c('Ben Cole'), c('10')],
              [c('2:15'), c('Ideas for spring'), c('Everyone'), c('20')],
              [c('2:35'), c('Budget and rooms'), c('Ana Ruiz'), c('15')],
              [c('2:50'), c('Who does what'), c('Mei Tan'), c('10')]
            ],
            { look: 'strong', hue: 'orange', parts: 'head' }
          ) +
          p('ahead', 'Please bring') +
          list(['Two ideas for an event', 'Your calendar for September to November', 'Prices from last year']) +
          p('ahead', 'Notes') +
          p('atext', '', { border: 'b 1 o d9b98a' }).repeat(4)
        );
      }
    },
    {
      id: 'press-release',
      name: 'Press release',
      group: 'Business',
      about: 'Tell newspapers and websites your news in the order they expect: headline, facts, a quote and who to call.',
      inside: ['Headline and one-line summary', 'Who, what, when, where and why', 'About your company and a contact'],
      words: 'news media announcement journalist',
      page: { margin: 'normal' },
      running: { footer: { left: 'Example Company', right: 'Page {page}' } },
      styles: {
        ntag: ['Label', { font: 'Inter', size: 11, bold: true, colour: '#ffffff', before: 8, after: 8 }],
        nwhen: ['Release time', { font: 'Inter', size: 10.5, bold: true, colour: '#a01746', before: 14, after: 10 }],
        ntitle: ['Headline', { font: 'Archivo', size: 28, bold: true, colour: '#221a1f', spacing: 1.15, after: 8 }],
        nsub: ['Summary', { font: 'Inter', size: 13, colour: '#6a5862', spacing: 1.5, after: 16 }],
        ntext: ['Text', { font: 'Inter', size: 10.5, colour: '#2d2429', spacing: 1.5, after: 11 }],
        nquote: ['Quote', { font: 'Source Serif 4', size: 15, italic: true, colour: '#a01746', spacing: 1.5, before: 6, after: 12 }],
        nhead: ['Heading', { font: 'Archivo', size: 13, bold: true, colour: '#a01746', before: 12, after: 6 }]
      },
      html: () =>
        table([100], [[cell(p('ntag', 'EXAMPLE COMPANY | PRESS RELEASE'), { shade: 'a01746' })]]) +
        p('nwhen', 'FOR RELEASE ON [DATE]') +
        p('ntitle', 'Local bakery sends its bread to school, by bicycle') +
        p('nsub', 'From Monday, 1,200 children in Ballarat get a fresh breakfast before their first lesson.') +
        p(
          'ntext',
          '<strong>BALLARAT, [Date]</strong> – Example Company starts a free breakfast for six schools this Monday. Every morning at seven, four riders bring warm bread, fruit and milk from the bakery to the school gates.'
        ) +
        p('ntext', 'The idea came from a teacher, who saw that one child in five arrived hungry. A test at one school last winter showed calmer mornings and fewer late arrivals.') +
        p('nquote', '“We bake at four anyway. A few more trays can change a whole day.”', { border: 'l 4 s a01746', indent: 14 }) +
        p('ntext', 'Priya Nair, owner of Example Company') +
        p('ntext', 'The program runs until the end of the school year. Parents, neighbours and shops can help with a donation or by riding one morning a month.') +
        p('nhead', 'About Example Company', { border: 't 1 s dcb3c3' }) +
        p('ntext', 'Example Company is a family bakery with 18 staff. It has baked bread in Ballarat since 1998.') +
        p('nhead', 'Contact for the media') +
        p('ntext', 'Daniel Moss | 0400 000 000 | media@example.com<br>Photos are available on request.')
    },
    {
      id: 'receipt',
      name: 'Receipt',
      group: 'Business',
      about: 'Confirm that you were paid: by whom, for what, how much and how.',
      inside: ['Receipt number and date', 'What was paid, with GST', 'Space for a signature'],
      words: 'payment proof cash paid sales',
      page: { margin: 'moderate' },
      styles: {
        etitle: ['Title', { font: 'Archivo', size: 32, bold: true, colour: '#1c6b3c', spacing: 1, after: 2 }],
        emeta: ['Details', { font: 'Inter', size: 10, colour: '#55655b', after: 2 }],
        eright: ['Company details', { font: 'Inter', size: 10, colour: '#55655b', align: 'right', after: 2 }],
        elab: ['Label', { font: 'Inter', size: 9, bold: true, colour: '#1c6b3c', before: 8, after: 3 }],
        etext: ['Text', { font: 'Inter', size: 10.5, colour: '#22302a', spacing: 1.5, after: 4 }],
        ebig: ['Amount', { font: 'Archivo', size: 24, bold: true, colour: '#1c6b3c', align: 'center', before: 12, after: 12 }]
      },
      html: () => {
        const c = text => p('etext', text);
        return (
          table(
            [50, 50],
            [
              [
                cell(p('etitle', 'Receipt') + p('emeta', 'Number R-1001') + p('emeta', '[Date]')),
                cell(p('eright', '<strong>Example Company</strong>') + p('eright', '1 Example Road, Perth WA 6000') + p('eright', '08 5550 0000'))
              ]
            ]
          ) +
          p('etext', '', { border: 'b 2 s 1c6b3c' }) +
          table(
            [50, 50],
            [
              [
                cell(p('elab', 'RECEIVED FROM') + c('Customer name') + c('24 Example Avenue, Perth WA 6000'), { shade: 'eaf5ee' }),
                cell(p('elab', 'PAID BY') + c('Bank card') + c('In full, on [Date]'), { shade: 'eaf5ee' })
              ]
            ]
          ) +
          p('elab', '') +
          table(
            [52, 14, 17, 17],
            [
              headRow('What was paid', '>Number', '>Price', '>Amount'),
              [c('Bicycle service'), right('1'), right('$120.00'), right('$120.00')],
              [c('Brake pads'), right('2'), right('$18.00'), right('$36.00')],
              [c('Inner tube'), right('1'), right('$14.00'), right('$14.00')],
              [cell('<strong>Total, with $15.45 GST</strong>', { across: 3 }), '<td><p style="text-align: right"><strong>$170.00</strong></p></td>']
            ],
            { look: 'strong', hue: 'green', parts: 'head' }
          ) +
          p('elab', '') +
          table([100], [[cell(p('ebig', 'Paid in full: $170.00'), { shade: 'eaf5ee' })]]) +
          p('elab', 'SIGNED FOR EXAMPLE COMPANY') +
          c('') +
          p('etext', 'Name and signature', { border: 't 1 s 9fbfac' }) +
          c('Thank you. Please keep this receipt for your records.')
        );
      }
    },
    {
      id: 'research-paper',
      name: 'Research paper',
      group: 'School and study',
      about: 'A paper with a title, a short summary, numbered parts, a table and references, set up for easy reading.',
      inside: ['Title, writers and summary', 'Numbered parts and a table of results', 'References at the end'],
      words: 'thesis university science abstract academic',
      page: { margin: 'moderate' },
      running: { footer: { right: 'Page {page} of {pages}' } },
      styles: {
        zttl: ['Title', { font: 'Source Serif 4', size: 22, bold: true, colour: '#1b1b22', align: 'center', spacing: 1.15, before: 6, after: 8 }],
        zwho: ['Writers', { font: 'Source Serif 4', size: 11, colour: '#4c4c57', align: 'center', after: 2 }],
        zabs: ['Summary', { font: 'Source Serif 4', size: 10.5, italic: true, colour: '#2d2d36', align: 'justify', spacing: 1.5, after: 6 }],
        zhead: ['Heading', { font: 'Source Serif 4', size: 13.5, bold: true, colour: '#1b1b22', before: 14, after: 6 }],
        ztext: ['Text', { font: 'Source Serif 4', size: 11, colour: '#1b1b22', align: 'justify', spacing: 1.15, after: 8 }],
        zcap: ['Caption', { font: 'Source Serif 4', size: 9.5, colour: '#4c4c57', before: 6, after: 6 }]
      },
      html: () => {
        const c = text => p('zcap', text);
        return (
          p('zttl', 'Shade from street trees and the heat of small shopping streets') +
          p('zwho', 'First Writer and Second Writer') +
          p('zwho', 'Your university, [Date]') +
          p('zhead', 'Summary', { border: 't 1 s 8d8d99' }) +
          p('zabs', 'We measured the temperature of twelve shopping streets on ten hot days. Streets with trees on both sides were 3.1 °C cooler at three in the afternoon. We describe how the measurements were made and what they mean for planning.', {
            border: 'b 1 s 8d8d99'
          }) +
          p('zhead', '1. Introduction') +
          p('ztext', 'Hot days are becoming more common in cities. Trees give shade and cool the air, but most studies look at parks. This paper asks what trees do for small streets with shops.') +
          p('zhead', '2. Method') +
          p('ztext', 'Twelve streets of the same width were chosen, four of each kind. A sensor at a height of two metres measured the air every ten minutes, from noon to six.') +
          p('zhead', '3. Results') +
          table(
            [46, 27, 27],
            [
              headRow('Kind of street', '>Average', '>Highest'),
              [c('No trees'), right('34.6 °C'), right('38.2 °C')],
              [c('Trees on one side'), right('33.0 °C'), right('36.4 °C')],
              [c('Trees on both sides'), right('31.5 °C'), right('34.1 °C')]
            ],
            { look: 'plain', parts: 'head' }
          ) +
          p('zcap', 'Table 1. Air temperature at 3 pm on ten hot days. Example figures.') +
          p('zhead', '4. What it means') +
          p('ztext', 'Trees on one side bring about half of the effect. Where there is no room for two rows, planting the sunny side first makes sense.') +
          p('zhead', 'References') +
          p('zcap', 'Smith, J. (2024). <em>The title of a book</em>. Name of the publisher.') +
          p('zcap', 'Lee, A., &amp; Brown, C. (2023). The title of an article. <em>Name of the Journal, 12</em>(3), 45–67.')
        );
      }
    },
    {
      id: 'certificate',
      name: 'Certificate',
      group: 'School and study',
      about: 'A festive certificate for a course, a competition or a thank you, made for printing sideways.',
      inside: ['Large name in the middle', 'Reason, date and two signatures', 'A frame around the page'],
      words: 'award diploma prize achievement completion',
      page: { margin: 'moderate', orientation: 'landscape' },
      colour: 'warm',
      border: 'double',
      styles: {
        dkick: ['Small line', { font: 'Inter', size: 13, bold: true, colour: '#9a7421', align: 'center', before: 70, after: 18 }],
        dbig: ['Certificate title', { font: 'Playfair Display', size: 50, bold: true, colour: '#1f3a4d', align: 'center', spacing: 1, after: 28 }],
        dline: ['Line', { font: 'Source Serif 4', size: 15, colour: '#4a5660', align: 'center', spacing: 1.5, after: 16 }],
        dname: ['Name', { font: 'Playfair Display', size: 42, italic: true, colour: '#9a7421', align: 'center', spacing: 1.5, before: 6, after: 20 }],
        dsign: ['Signature', { font: 'Inter', size: 10.5, colour: '#4a5660', align: 'center', before: 6 }]
      },
      html: () =>
        p('dkick', 'EXAMPLE LEARNING CENTRE') +
        p('dbig', 'Certificate of Achievement') +
        p('dline', 'This certificate is presented to') +
        p('dname', 'Amelia Hartley', { border: 'b 1 s cdb27c' }) +
        p('dline', 'for completing the course <strong>First Aid at Work</strong><br>with eighteen hours of practice and an excellent final test.') +
        p('dline', '[Date]') +
        p('dline', '') +
        table(
          [10, 32, 16, 32, 10],
          [['', cell(p('dsign', 'Course leader', { border: 't 1 s 9a7421' })), '', cell(p('dsign', 'Director', { border: 't 1 s 9a7421' })), '']]
        )
    },
    {
      id: 'brochure',
      name: 'Three-part brochure',
      group: 'Business',
      about: 'A sideways page in three parts to print and fold: what you do, what it costs and where to find you.',
      inside: ['Three panels, side by side', 'Services with prices', 'Opening times and contact details'],
      words: 'leaflet pamphlet tri-fold flyer marketing',
      page: { margin: 'narrow', orientation: 'landscape' },
      border: 'none',
      styles: {
        ohead: ['Heading', { font: 'Archivo', size: 18, bold: true, colour: '#0f5e74', before: 12, after: 8 }],
        otext: ['Text', { font: 'Inter', size: 10.5, colour: '#24343a', spacing: 1.5, after: 8 }],
        oname: ['Service', { font: 'Inter', size: 11, bold: true, colour: '#0f5e74', before: 6, after: 1 }],
        okick: ['Small line', { font: 'Inter', size: 10, bold: true, colour: '#a9e0e8', before: 70, after: 10 }],
        obig: ['Cover title', { font: 'Archivo', size: 36, bold: true, colour: '#ffffff', spacing: 1, after: 14 }],
        olight: ['Cover text', { font: 'Inter', size: 12, colour: '#e3f5f8', spacing: 1.5, after: 10 }]
      },
      html: () => {
        const service = (name, price, words) => p('oname', `${name}, ${price}`) + p('otext', words);
        return table(
          [32, 2, 32, 2, 32],
          [
            [
              cell(
                p('ohead', 'What we do') +
                  service('Tidy garden', '$60 an hour', 'Mowing, edges, weeding and everything taken away.') +
                  service('New beds', 'from $450', 'Good soil, native plants and a watering plan.') +
                  service('Trees and hedges', 'from $180', 'Safe cutting by two trained people.') +
                  service('A year of care', '$140 a month', 'One visit a month, and we choose the right jobs for the season.') +
                  p('otext', '')
              ),
              '',
              cell(
                p('ohead', 'Why people call us') +
                  list(['A fixed price before we start', 'The same two gardeners every time', 'We come when we say we will']) +
                  p('ohead', 'Where to find us') +
                  p('otext', '1 Example Road, Hobart TAS 7000<br>03 5550 0000<br>hello@example.com') +
                  p('ohead', 'Open') +
                  p('otext', 'Monday to Friday, 7 am to 4 pm<br>Saturday, 8 am to noon'),
                { shade: 'e6f4f7' }
              ),
              '',
              cell(
                p('okick', 'EXAMPLE GARDENS') +
                  p('obig', 'A garden you want to sit in') +
                  p('olight', 'Planting, tidying and care for gardens of every size.') +
                  p('olight', '') +
                  p('olight', 'Ask for a free first visit.') +
                  p('olight', '').repeat(9),
                { shade: '0f5e74' }
              )
            ]
          ]
        );
      }
    },
    {
      id: 'menu',
      name: 'Menu',
      group: 'Home and events',
      about: 'A menu for a café, a wedding or a dinner at home, with courses, dishes and prices.',
      inside: ['Starters, mains and desserts', 'A short line under each dish', 'Prices lined up at the right'],
      words: 'restaurant cafe food dinner wedding dishes',
      page: { margin: 'normal' },
      border: 'none',
      styles: {
        mname: ['Name of the place', { font: 'Playfair Display', size: 42, bold: true, colour: '#ffffff', align: 'center', spacing: 1, before: 18, after: 4 }],
        msub: ['Line below the name', { font: 'Inter', size: 11, colour: '#d9e5d6', align: 'center', after: 18 }],
        mhead: ['Course', { font: 'Playfair Display', size: 22, italic: true, colour: '#33513a', align: 'center', before: 18, after: 10 }],
        mdish: ['Dish', { font: 'Inter', size: 12, bold: true, colour: '#26332a', before: 5, after: 2 }],
        mnote: ['Description', { font: 'Source Serif 4', size: 11, italic: true, colour: '#66756a', after: 6 }],
        mfoot: ['Last line', { font: 'Inter', size: 9.5, colour: '#66756a', align: 'center', before: 16 }]
      },
      html: () => {
        const dish = (name, price, words) => p('mdish', `${name}${tab}${price}`, { tabs: '600r' }) + p('mnote', words);
        return (
          table([100], [[cell(p('mname', 'The Olive Branch') + p('msub', 'Kitchen and garden, open from noon'), { shade: '33513a' })]]) +
          p('mhead', 'To start') +
          dish('Tomato and basil soup', '$12', 'With warm bread from our oven') +
          dish('Grilled peaches', '$15', 'Fresh cheese, mint and honey') +
          dish('Mushroom toast', '$14', 'Garlic, thyme and a soft egg') +
          p('mhead', 'Main dishes') +
          dish('Lemon chicken', '$28', 'Roast potatoes and green beans') +
          dish('Fish of the day', '$32', 'Ask us what came in this morning') +
          dish('Pumpkin risotto', '$25', 'Sage and toasted seeds, vegetarian') +
          p('mhead', 'Something sweet') +
          dish('Chocolate cake', '$13', 'Served warm, with cream') +
          dish('Berries and ice cream', '$11', 'Whatever the garden gives us') +
          p('mfoot', 'Please tell us about allergies before you order.', { border: 't 1 s b8c9bb' })
        );
      }
    },
    {
      id: 'memo',
      name: 'Memo',
      group: 'Business',
      about: 'A short note to people at work: who it is for, what it is about and what they need to do.',
      inside: ['To, from, date and subject', 'The main point first', 'What to do, and by when'],
      words: 'memorandum office internal notice announcement',
      page: { margin: 'normal' },
      styles: {
        hbig: ['Title', { font: 'Archivo', size: 34, bold: true, colour: '#1f3f7d', spacing: 1, after: 10 }],
        hlab: ['Label', { font: 'Inter', size: 10.5, bold: true, colour: '#1f3f7d', before: 4, after: 4 }],
        hval: ['Detail', { font: 'Inter', size: 10.5, colour: '#262b38', before: 4, after: 4 }],
        hhead: ['Heading', { font: 'Archivo', size: 14, bold: true, colour: '#1f3f7d', before: 14, after: 6 }],
        htext: ['Text', { font: 'Inter', size: 10.5, colour: '#262b38', spacing: 1.5, after: 10 }]
      },
      html: () => {
        const line = (label, text) => [p('hlab', label), p('hval', text)];
        return (
          p('hbig', 'Memo') +
          table([18, 82], [line('To', 'Everyone in the shop and the workshop'), line('From', 'Grace Webb'), line('Date', '[Date]'), line('Subject', '<strong>New opening times from 1 March</strong>')]) +
          p('htext', '', { border: 'b 2 s 1f3f7d' }) +
          p('htext', 'From 1 March we open at eight instead of nine, Monday to Friday. Weekend times stay the same.') +
          p('hhead', 'Why we are changing') +
          p('htext', 'Four customers in ten told us that they would like to come before work. A test in November brought 30 more visitors a week.') +
          p('hhead', 'What this means for you') +
          list(['The early shift starts at 7:45.', 'The late shift ends at 4:45, one hour earlier than now.', 'Deliveries still arrive at ten.']) +
          p('hhead', 'What to do') +
          p('htext', 'Please tell Grace by Friday which shift you prefer. The new plan is on the wall from next Wednesday.')
        );
      }
    },
    {
      id: 'handbook',
      name: 'Team handbook',
      group: 'Reports and proposals',
      about: 'Everything a new person needs to know, with a cover, short chapters and a table of people to ask.',
      inside: ['Cover page', 'Welcome, working hours and leave', 'Who to ask for what'],
      words: 'employee manual guide policy onboarding',
      pictures: 2,
      page: { margin: 'normal' },
      running: { footer: { left: 'Team handbook', right: 'Page {page} of {pages}' }, firstDifferent: true },
      styles: {
        jgap: ['Space', { font: 'Inter', size: 40, spacing: 2 }],
        jkick: ['Cover line', { font: 'Inter', size: 12, bold: true, colour: '#cfe9d6', after: 14 }],
        jbig: ['Cover title', { font: 'Playfair Display', size: 54, bold: true, colour: '#ffffff', spacing: 1, after: 18 }],
        jsub: ['Cover subtitle', { font: 'Inter', size: 15, colour: '#e4f3e8', spacing: 1.5 }],
        jhead: ['Heading', { font: 'Playfair Display', size: 20, bold: true, colour: '#1c5a38', before: 14, after: 8 }],
        jtext: ['Text', { font: 'Inter', size: 10.5, colour: '#24332b', spacing: 1.5, after: 8 }]
      },
      html: () => {
        const c = text => p('jtext', text);
        return (
          table(
            [100],
            [[cell(p('jgap', '').repeat(3) + p('jkick', 'EXAMPLE COMPANY') + p('jbig', 'Team<br>handbook') + p('jsub', 'How we work, who helps you and what you can count on') + p('jgap', '').repeat(3) + p('jsub', '[Month and year]'), { shade: '1c5a38' })]]
          ) +
          newPage +
          p('jhead', 'Welcome') +
          c('We are glad that you are here. This handbook answers most questions of your first weeks. If something is missing, ask. The next edition will be better because of you.') +
          p('jhead', 'Working hours') +
          list(['Shop: Monday to Saturday, 8 am to 5 pm', 'Office: Monday to Friday, 9 am to 5 pm', 'Half an hour for lunch, away from your desk']) +
          p('jhead', 'Leave') +
          c('Ask for a holiday at least two weeks before it starts. When you are ill, call before eight in the morning. Get well first, messages can wait.') +
          p('jhead', 'Who to ask') +
          table(
            [40, 32, 28],
            [
              headRow('Question', 'Person', 'Phone'),
              [c('Pay and holidays'), c('Grace Webb'), c('0491 570 006')],
              [c('Machines and repairs'), c('Leo Hart'), c('0491 570 156')],
              [c('Computer and phone'), c('Ivy Chen'), c('0491 570 157')]
            ],
            { look: 'strong', hue: 'green', parts: 'head' }
          ) +
          p('jhead', 'Three things that matter to us') +
          list(['We help before we are asked.', 'We say when something goes wrong.', 'We leave a place cleaner than we found it.'])
        );
      }
    },
    {
      id: 'business-cards',
      name: 'Business cards',
      group: 'Business',
      about: 'Eight cards on one page, ready to print and cut. Change the first one and copy it to the others.',
      inside: ['Eight cards on an A4 page', 'Name, role and contact details', 'Lines that show where to cut'],
      words: 'visiting card contact print name',
      page: { margin: 'narrow' },
      border: 'none',
      styles: {
        qname: ['Name', { font: 'Archivo', size: 17, bold: true, colour: '#14504e', before: 22, after: 1 }],
        qrole: ['Role', { font: 'Inter', size: 10, colour: '#5d6f6d', after: 14 }],
        qline: ['Contact details', { font: 'Inter', size: 9.5, colour: '#2b3635', after: 3 }],
        qlast: ['Company', { font: 'Archivo', size: 10, bold: true, colour: '#d06a1f', before: 8, after: 20 }]
      },
      html: () => {
        const card = cell(
          p('qname', 'Amelia Hartley') + p('qrole', 'Project manager') + p('qline', '0400 000 000') + p('qline', 'amelia@example.com') + p('qline', '1 Example Road, Melbourne VIC 3000') + p('qlast', 'EXAMPLE COMPANY')
        );
        return table([50, 50], Array.from({ length: 4 }, () => [card, card]), { look: 'boxed', hue: 'grey' });
      }
    },
    {
      id: 'thank-you-card',
      name: 'Thank you card',
      group: 'Home and events',
      about: 'A warm card to print or send after a wedding, a birthday or a kind favour.',
      inside: ['Large handwritten-style greeting', 'Room for your own words', 'A soft page colour'],
      words: 'greeting card thanks birthday wedding note',
      page: { margin: 'moderate', orientation: 'landscape' },
      colour: 'warm',
      border: 'none',
      styles: {
        utop: ['Small line', { font: 'Inter', size: 12, bold: true, colour: '#f7d9cf', align: 'center', before: 40, after: 10 }],
        ubig: ['Greeting', { font: 'Playfair Display', size: 66, italic: true, colour: '#ffffff', align: 'center', spacing: 1, after: 44 }],
        utext: ['Text', { font: 'Source Serif 4', size: 16, colour: '#5a3a35', align: 'center', spacing: 1.5, after: 12 }],
        uname: ['Names', { font: 'Playfair Display', size: 22, italic: true, colour: '#b0503f', align: 'center', before: 8 }]
      },
      html: () =>
        table([100], [[cell(p('utop', 'FROM ALL OF US') + p('ubig', 'Thank you'), { shade: 'b0503f' })]]) +
        p('utext', '') +
        p('utext', 'Dear Mei and Tom,') +
        p('utext', 'thank you for the beautiful bowl and for dancing until the very last song.<br>The day would not have been the same without you.') +
        p('uname', 'Eleanor and James')
    },
    // The next four carry the words of the documents in WordCraft (MIT, see THIRD_PARTY_NOTICES.md), set for Pages.
    {
      id: 'studio-handbook',
      name: 'Studio handbook',
      group: 'Reports and proposals',
      about: 'A friendly guide for a shared place: why it exists, what everyone agrees on and who looks after what.',
      inside: ['Headings, lists and a quote', 'A table of shared equipment', 'Page numbers at the bottom'],
      words: 'community club makers rules guide artcraft wordcraft',
      pictures: 2,
      page: { margin: 'normal' },
      running: { header: { left: 'The Open Studio Handbook', right: 'Spring edition' }, footer: { right: 'Page {page} of {pages}' } },
      styles: {
        wtitle: ['Title', { font: 'Archivo', size: 30, bold: true, colour: '#0f3f57', spacing: 1, after: 4 }],
        wsub: ['Subtitle', { font: 'Inter', size: 13, colour: '#5c6b75', after: 16 }],
        whead: ['Heading', { font: 'Archivo', size: 18, bold: true, colour: '#156082', before: 14, after: 6 }],
        wsmall: ['Small heading', { font: 'Archivo', size: 13.5, bold: true, colour: '#156082', before: 10, after: 5 }],
        wtext: ['Text', { font: 'Inter', size: 10.5, colour: '#26323a', spacing: 1.5, after: 8 }],
        wquote: ['Quote', { font: 'Source Serif 4', size: 15, italic: true, colour: '#405563', align: 'center', before: 10, after: 12 }]
      },
      html: () => {
        const c = text => p('wtext', text);
        return (
          p('wtitle', 'The Open Studio Handbook') +
          p('wsub', 'How a small community of makers shares space, tools and time') +
          c('Every Thursday evening the old print shop on Alder Street fills with people who make things. <strong>Painters</strong> set up by the north windows, <em>letterpress</em> regulars claim the back room, and somebody always brings bread. This handbook collects what we have learned about running a shared studio: the routines that keep it pleasant, the tools we pool, and the small agreements that let thirty strangers become a crew.') +
          p('whead', 'Why share a studio?') +
          c('Rent is the obvious reason, but it is not the best one. A shared room puts your work next to work you would never have seen otherwise. A ceramicist explains glaze chemistry to a comic artist; a photographer borrows a loom for a still life. The cross-talk is the point.') +
          p('wquote', 'A studio is a place where unfinished things are welcome.') +
          p('wsmall', 'What we agree on') +
          list(['<strong>Clean as you go.</strong> Leave a table the way you would like to find it.', '<strong>Label what is yours.</strong> Unlabelled supplies on the commons shelf are fair game.', '<strong>Ask before you borrow.</strong> Even from the shelf, a quick note helps everyone keep track.', '<strong>Quiet hours</strong> run from 9 to 11 on weekday mornings.']) +
          p('wsmall', 'Shared equipment') +
          c('The table lists what the members own together and who keeps each thing in working order.') +
          table(
            [30, 24, 20, 26],
            [
              headRow('Equipment', 'Place', 'Steward', 'Booking'),
              [c('Etching press'), c('Back room'), c('Mara O.'), c('Sign-up sheet')],
              [c('Kiln (cone 10)'), c('Yard shed'), c('Theo P.'), c('48 hours before')],
              [c('Large-format printer'), c('Office'), c('Ines R.'), c('Calendar')],
              [c('Light table'), c('North windows'), c('Anyone'), c('First come')]
            ],
            { look: 'strong', hue: 'blue', parts: 'head' }
          ) +
          newPage +
          p('whead', 'Opening the studio') +
          list(['Switch on the main breaker by the door.', 'Open both skylights unless it is raining.', 'Start the kettle. This step is not optional.', 'Check the booking sheet for the kiln and press.'], 'ol') +
          p('whead', 'Membership') +
          c('Membership is <strong>pay what you can</strong>, reviewed every season. New members shadow a regular for their first two visits, and everyone takes one cleaning shift a month. If you have never made anything before, you are exactly who we hoped would show up.') +
          c('Questions go to the front desk, or to the notice board by the sink.')
        );
      }
    },
    {
      id: 'simple-letter',
      name: 'Simple letter',
      group: 'Resumes and letters',
      about: 'A plain letter with everything on the left: your address, theirs and room for what you want to say.',
      inside: ['Your name as the letterhead', 'Both addresses and the date', 'A hint for what to write'],
      words: 'block formal post mail artcraft wordcraft',
      page: { margin: 'normal' },
      styles: {
        vname: ['Your name', { font: 'Archivo', size: 28, bold: true, colour: '#0f3f57', spacing: 1, after: 4 }],
        vline: ['Address', { font: 'Inter', size: 11, colour: '#3c4850', after: 2 }],
        vtext: ['Text', { font: 'Inter', size: 11, colour: '#26323a', spacing: 1.5, after: 12 }]
      },
      html: () =>
        p('vname', 'Your Name') +
        p('vline', '123 Your Street, City 0000 | you@example.com') +
        p('vtext', '') +
        p('vtext', '[Date]') +
        p('vline', 'Recipient Name') +
        p('vline', 'Title, Company') +
        p('vline', 'Street Address') +
        p('vtext', '') +
        p('vtext', 'Dear Recipient,') +
        p('vtext', 'Start with a sentence that says why you are writing. Keep paragraphs short and specific, and close with what you would like to happen next.') +
        p('vtext', 'Thank you for your time.') +
        p('vtext', 'Sincerely,') +
        p('vtext', '') +
        p('vtext', 'Your Name')
    },
    {
      id: 'simple-resume',
      name: 'Simple resume',
      group: 'Resumes and letters',
      about: 'One clear page with experience, education and skills, and the years on the right.',
      inside: ['Name and contact on top', 'Years lined up on the right', 'Easy to read for people and machines'],
      words: 'cv plain one page artcraft wordcraft',
      page: { margin: 'normal' },
      styles: {
        xname: ['Name', { font: 'Archivo', size: 30, bold: true, colour: '#0f3f57', spacing: 1, after: 4 }],
        xcontact: ['Contact', { font: 'Inter', size: 11, colour: '#5c6b75', after: 10 }],
        xhead: ['Heading', { font: 'Archivo', size: 16, bold: true, colour: '#156082', before: 16, after: 8 }],
        xtext: ['Text', { font: 'Inter', size: 11, colour: '#26323a', spacing: 1.5, after: 4 }]
      },
      html: () => {
        const rows = (...lines) => table([72, 28], lines.map(([what, when]) => [p('xtext', what), right(`<em>${when}</em>`)]));
        const line = { border: 't 1 s 9cc3d2' };
        return (
          p('xname', 'Alex Rivera') +
          p('xcontact', 'Illustrator | alex@example.com | portfolio.example.com') +
          p('xhead', 'Experience', line) +
          rows(['Lead Illustrator, Harbor Books', '2021 to now'], ['Freelance Illustrator', '2016 to 2021']) +
          p('xhead', 'Education', line) +
          rows(['BFA Illustration, Coastal College of Art', '2016']) +
          p('xhead', 'Skills', line) +
          p('xtext', 'Ink, gouache, digital painting, book layout, lettering')
        );
      }
    },
    {
      id: 'simple-report',
      name: 'Simple report',
      group: 'Reports and proposals',
      about: 'The usual parts of a report in the right order, with a hint in each one.',
      inside: ['Summary first', 'Background and findings', 'What should happen next'],
      words: 'plain outline structure artcraft wordcraft',
      page: { margin: 'normal' },
      running: { footer: { right: 'Page {page} of {pages}' } },
      styles: {
        ytitle: ['Title', { font: 'Archivo', size: 32, bold: true, colour: '#0f3f57', spacing: 1, after: 4 }],
        ysub: ['Subtitle', { font: 'Inter', size: 13, colour: '#5c6b75', after: 14 }],
        yhead: ['Heading', { font: 'Archivo', size: 18, bold: true, colour: '#156082', before: 16, after: 6 }],
        ysmall: ['Small heading', { font: 'Archivo', size: 13.5, bold: true, colour: '#156082', before: 8, after: 5 }],
        ytext: ['Text', { font: 'Inter', size: 11, colour: '#26323a', spacing: 1.5, after: 8 }]
      },
      html: () =>
        p('ytitle', 'Report title') +
        p('ysub', 'Subtitle or date') +
        p('yhead', 'Summary') +
        p('ytext', 'Summarise the findings in two or three sentences.') +
        p('yhead', 'Background') +
        p('ytext', 'Describe the context and the question the report answers.') +
        p('yhead', 'Findings') +
        p('ysmall', 'First finding') +
        p('ytext', 'Explain the evidence.') +
        p('yhead', 'Recommendations') +
        p('ytext', 'List what should happen next.')
    },
    {
      id: 'month-calendar',
      name: 'Month calendar',
      group: 'Home and events',
      about: 'One month on a page to print and hang on the wall, with a box for every day.',
      inside: ['Seven days across, five weeks down', 'Room to write in every box', 'A line for what matters this month'],
      words: 'planner dates wall print schedule',
      page: { margin: 'narrow', orientation: 'landscape' },
      styles: {
        zmonth: ['Month', { font: 'Playfair Display', size: 34, bold: true, colour: '#5b2f7a', spacing: 1, after: 6 }],
        zday: ['Day', { font: 'Inter', size: 11, bold: true, colour: '#5b2f7a', after: 40 }],
        znote: ['Note', { font: 'Inter', size: 11, colour: '#4d4658', before: 8 }]
      },
      html: () => {
        const boxOf = number => cell(p('zday', number > 31 ? '' : String(number)), number % 7 === 6 || number % 7 === 0 ? { shade: 'f4eefa' } : {});
        return (
          p('zmonth', '[Month and year]') +
          table(
            [14, 14, 14, 14, 14, 15, 15],
            [headRow('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'), ...Array.from({ length: 5 }, (_, week) => Array.from({ length: 7 }, (__, day) => boxOf(week * 7 + day + 1)))],
            { look: 'boxed', hue: 'purple', parts: 'head' }
          ) +
          p('znote', '<strong>This month:</strong> [What matters most]')
        );
      }
    },
    {
      id: 'address-labels',
      name: 'Address labels',
      group: 'Business',
      about: 'Eighteen labels on one page for letters and parcels. Change the first one and copy it to the others.',
      inside: ['Three across and six down', 'Name and address on each', 'Lines that show where to cut'],
      words: 'stickers mail post envelope print sheet',
      page: { margin: 'narrow' },
      border: 'none',
      styles: {
        aname: ['Name', { font: 'Archivo', size: 12.5, bold: true, colour: '#1f3f7d', before: 16, after: 3 }],
        aline: ['Address', { font: 'Inter', size: 10, colour: '#2b3340', after: 2 }],
        alast: ['Last line', { font: 'Inter', size: 10, colour: '#2b3340', after: 18 }]
      },
      html: () => {
        const label = cell(p('aname', 'Amelia Hartley') + p('aline', '1 Example Road') + p('alast', 'Melbourne VIC 3000'));
        return table([33, 33, 34], Array.from({ length: 6 }, () => [label, label, label]), { look: 'boxed', hue: 'grey' });
      }
    }
  ];

  const extras = item => ({
    styles: Object.entries(item.styles).map(([id, [name, look]]) => ({ id, name, before: 0, after: 0, ...look })),
    sources: [],
    citing: 'apa'
  });
  // The finished document, in the form that Pages keeps.
  function build(id) {
    const item = LIST.find(other => other.id === id);
    if (!item) throw new Error('This template was not found.');
    return {
      title: item.name,
      html: item.html(),
      styleSet: 'brightdesk',
      watermark: 'none',
      pageColor: item.colour || 'white',
      pageBorder: item.border || 'subtle',
      pageSettings: {
        size: 'A4',
        orientation: 'portrait',
        margin: 'normal',
        ...item.page
      },
      extras: extras(item),
      ...(item.running
        ? {
            running: {
              header: {},
              footer: {},
              firstDifferent: false,
              ...item.running
            }
          }
        : {})
    };
  }
  const items = LIST.map(({ id, name, group, about, inside, words, pictures = 1 }) => ({
    id,
    name,
    group,
    about,
    inside,
    words,
    pictures
  }));
  return Object.freeze({ items: Object.freeze(items), build });
});
