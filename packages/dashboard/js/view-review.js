/**
 * Lesson Studio · Dashboard View: Human Review Packet & Sign-Off (view-review.js)
 */

import { escHtml } from './charts.js';

export function renderReviewView({ root, data, ui, actions }) {
  const created = data.createdLessons || [];
  if (!created.length) {
    root.innerHTML = '<div class="empty-state">No lessons available for human review yet.</div>';
    return;
  }

  const lesson = created.find((c) => c.slug === ui.selectedCreatedSlug) || created[0];
  const rev = lesson.review || { approvedSlides: {}, slideNotes: {}, finalVerdict: 'pending', finalNotes: '' };
  const slides = lesson.slides || [];
  const approvedCount = slides.filter((s) => rev.approvedSlides?.[String(s.slide)]).length;

  root.innerHTML = `
    <div class="toolbar">
      <select id="revLessonPicker" class="select-input" aria-label="Select lesson to review">
        ${created.map((c) => `<option value="${escHtml(c.slug)}" ${c.slug === lesson.slug ? 'selected' : ''}>${escHtml(c.slug)} — ${escHtml(c.title)}</option>`).join('')}
      </select>
      <span class="mono">${approvedCount}/${slides.length} slides approved</span>
    </div>

    <div class="split-layout">
      <div>
        <table class="data-table">
          <thead>
            <tr>
              <th>Approve</th>
              <th>Slide</th>
              <th>Type</th>
              <th>Title</th>
              <th>Review Note</th>
            </tr>
          </thead>
          <tbody>
            ${slides.map((sl) => {
              const key = String(sl.slide);
              const checked = Boolean(rev.approvedSlides?.[key]);
              const note = rev.slideNotes?.[key] || '';
              return `
                <tr>
                  <td><input type="checkbox" data-approve-slide="${key}" ${checked ? 'checked' : ''} aria-label="Approve slide ${key}"></td>
                  <td class="mono">${String(sl.slide).padStart(2, '0')}</td>
                  <td class="mono">${escHtml(sl.type)}</td>
                  <td>${escHtml(sl.title)}</td>
                  <td><input type="text" class="text-input" data-note-slide="${key}" value="${escHtml(note)}" placeholder="Add visual or factual note…"></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>

      <aside class="side-panel">
        <h3>Final Sign-Off</h3>
        <label class="field-label" for="revVerdict">Verdict</label>
        <select id="revVerdict" class="select-input">
          <option value="pending" ${rev.finalVerdict === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="changes-requested" ${rev.finalVerdict === 'changes-requested' ? 'selected' : ''}>Changes Requested</option>
          <option value="approved" ${rev.finalVerdict === 'approved' ? 'selected' : ''}>Approved for Release</option>
        </select>

        <label class="field-label" for="revNotes">Sign-Off Notes</label>
        <textarea id="revNotes" class="text-input" rows="4" placeholder="Record overall assessment and next actions…">${escHtml(rev.finalNotes || '')}</textarea>

        <div style="margin-top:12px;">
          <button type="button" class="btn-primary btn-sm" id="saveReviewBtn">Save Sign-Off</button>
        </div>
      </aside>
    </div>
  `;

  root.querySelector('#revLessonPicker')?.addEventListener('change', (e) => {
    ui.selectedCreatedSlug = e.target.value;
    actions.rerender();
  });

  const collectAndSave = () => {
    const approvedSlides = {};
    const slideNotes = {};
    root.querySelectorAll('input[data-approve-slide]').forEach((cb) => {
      if (cb.checked) approvedSlides[cb.dataset.approveSlide] = true;
    });
    root.querySelectorAll('input[data-note-slide]').forEach((inp) => {
      const val = inp.value.trim();
      if (val) slideNotes[inp.dataset.noteSlide] = val;
    });
    const finalVerdict = root.querySelector('#revVerdict')?.value || 'pending';
    const finalNotes = root.querySelector('#revNotes')?.value || '';
    actions.saveLessonReview(lesson.slug, { approvedSlides, slideNotes, finalVerdict, finalNotes });
  };

  root.querySelector('#saveReviewBtn')?.addEventListener('click', collectAndSave);
  root.querySelectorAll('input[data-approve-slide]').forEach((cb) => {
    cb.addEventListener('change', collectAndSave);
  });
}
