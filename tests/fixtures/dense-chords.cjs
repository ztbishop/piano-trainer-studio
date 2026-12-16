// Shared by the simulated player and the renderer benchmark. Sixteenths, two staves.
const chords = [[60,64,48],[62,65,50],[64,67,52],[65,69,53]];
const pitches = ['C','','D','','E','F','','G','','A'];
function note(midi, staff, chord = false) {
    return '<note>' + (chord ? '<chord/>' : '') + '<pitch><step>' + pitches[midi % 12]
        + '</step><octave>' + (Math.floor(midi / 12) - 1) + '</octave></pitch><duration>1</duration><voice>'
        + staff + '</voice><type>16th</type><staff>' + staff + '</staff></note>';
}
function makeScore(measures, bpm) {
    const attributes = '<attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time><staves>2</staves><clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>';
    const bar = Array.from({length:16}, (_, i) => chords[i % chords.length]);
    return '<?xml version="1.0" encoding="UTF-8"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">'
        + Array.from({length:measures}, (_, i) => '<measure number="' + (i + 1) + '">'
            + (i ? '' : attributes + '<direction><direction-type><metronome><beat-unit>quarter</beat-unit><per-minute>' + bpm
                + '</per-minute></metronome></direction-type><sound tempo="' + bpm + '"/></direction>')
            + bar.map(([a,b]) => note(a,1) + note(b,1,true)).join('') + '<backup><duration>16</duration></backup>'
            + bar.map(([, ,c]) => note(c,2)).join('') + '</measure>').join('') + '</part></score-partwise>';
}
module.exports = {chords, makeScore};
