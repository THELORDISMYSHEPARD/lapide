// Words that belong to one topic, as the book uses them. Before the bar: searched together. After it: offered as extra words.
const TOPICS = `
Last Supper: last supper, lord's supper, supper of the lord, cenacle, upper room | eucharist, paschal lamb, washing of the feet, betrayal
Eucharist: eucharist, blessed sacrament, holy communion, body of christ, transubstantiation, real presence | sacrifice of the mass, viaticum, bread of life, manna, communicants
The Mass: sacrifice of the mass, holy mass, unbloody sacrifice | eucharist, melchizedek, altar
Priesthood: priesthood, holy orders, ordination, ordained priests | priest, bishop, keys, laying on of hands, melchizedek
Almsgiving: alms, almsgiving | works of mercy, the poor, liberality, beneficence
Prayer: prayer, pray | contemplation, meditation, invocation, perseverance in prayer
Fasting: fasting, fast, abstinence | lent, sobriety, gluttony
Humility: humility, humble | lowliness, abasement, pride
Pride: pride, proud, arrogance, haughtiness | vainglory, ambition, boasting
Penance: penance, repentance, penitence, penitent | contrition, compunction, satisfaction, confession, tears
Confession: confession of sins, sacrament of penance, absolution, sacramental confession, confess sins, confess his sins | confession, contrition, keys
Purgatory: purgatory, purgatorial | prayers for the dead, suffrages, souls of the dead
Hell: hell, gehenna, damned, damnation | eternal fire, reprobate, unquenchable fire, worm
Heaven: beatific vision, heavenly glory, kingdom of heaven, blessed in heaven | heaven, beatitude, eternal life
Virgin Mary: blessed virgin, virgin mary, mother of god, mother of christ | new eve, immaculate, annunciation, assumption
Predestination: predestination, predestined, predestinate | the elect, reprobation, election, foreknowledge
Free will: free will, free choice, freedom of the will | grace, consent of the will, liberty
Grace: grace, sanctifying grace, prevenient grace, sufficient grace | justification, merit, free will
Faith and works: good works, faith without works, faith alone, justified by faith | justification, merit
Justification: justification, justified | righteousness, sanctification, good works
Baptism: baptism, baptized, baptismal | regeneration, laver, original sin, catechumen
Original sin: original sin, concupiscence | adam, fall of adam, stain
Holy Spirit: holy spirit, holy ghost | paraclete, gifts of the holy spirit, pentecost
Trinity: trinity, three persons, consubstantial | procession, divine persons, begotten
Peter and the Pope: primacy, vicar of christ, supreme pontiff, roman pontiff, chair of peter | keys, rock, pope, apostolic see
The Church: catholic church, church militant, church triumphant, bride of christ | body of christ, heretics, unity of the church
Cross: cross, crucified, crucifixion | passion, calvary, nails, bronze serpent
Passion of Christ: passion of christ, passion of the lord, scourging, crown of thorns | gethsemane, agony, calvary, crucifixion
Resurrection: resurrection | risen, rose from the dead, glorified body, third day
Second Coming: day of judgment, second coming, last judgment, antichrist | end of the world, tribulation, elijah, enoch
Antichrist: antichrist | elijah, enoch, end of the world, beast, gog
Angels: angel, guardian angel | archangel, seraphim, cherubim, michael, gabriel
Devil: devil, satan, demon, lucifer | temptation, exorcism, unclean spirit, evil spirits
Temptation: temptation, tempted, tempter | trial, concupiscence, devil
Marriage: marriage, matrimony, wedlock | husband, wife, divorce, indissoluble
Virginity: virginity, celibacy, continence, consecrated virgins, sacred virgins | virgins, chastity, eunuchs, widows
Chastity: chastity, chaste, purity | virginity, lust, modesty
Lust: lust, fornication, impurity, unchaste | adultery, concupiscence, chastity
Anger: anger, wrath, angry | meekness, revenge, patience
Forgiveness: forgiveness of injuries, forgive, pardon, love of enemies | mercy, enemies, revenge
Love of God: love of god, charity toward god, love god | charity, friendship with god, fervor
Charity: charity, love of neighbor, brotherly love, fraternal charity | almsgiving, love of enemies, friendship
Mercy: mercy, merciful, works of mercy | compassion, almsgiving, clemency
Patience: patience, patient, long-suffering | adversity, tribulation, meekness, perseverance
Suffering: tribulation, affliction, adversity, persecution | patience, cross, martyrdom
Martyrdom: martyrdom, martyr | persecution, blood of the martyrs, confessors
Death: death, meditation on death, hour of death, fear of death | mortality, dying, preparation for death
Obedience: obedience, obedient | superiors, disobedience, will of god
Poverty: poverty, poor in spirit, evangelical counsels | detachment, riches, religious state
Riches: riches, avarice, covetousness, greed | usury, wealth, mammon, poverty
Wisdom: wisdom, prudence | fear of the lord, knowledge, folly
Fear of God: fear of god, fear of the lord, filial fear, servile fear | reverence, wisdom
Silence and speech: tongue, silence, detraction, slander | lying, flattery, idle word, murmuring
Envy: envy, jealousy, envious | hatred, rivalry
Drunkenness: drunkenness, gluttony, wine, drunkard | sobriety, temperance, fasting
Parents and children: honor of parents, education of children, honor your father, parents | sons, discipline, correction
Work and idleness: idleness, sloth, laziness, diligence | labor, ants
Perseverance: perseverance, persevere | constancy, lukewarm
Lukewarmness: lukewarm, tepid, tepidity | fervor, sloth
Sabbath: sabbath, lord's day | rest, sunday, feast
Relics and images: relics, images of the saints | saints, idolatry, invocation of the saints
Saints: invocation of the saints, intercession of the saints, saints in heaven | relics, communion of saints
Miracles: miracle | signs and wonders, prophecy, healing
Prophecy: prophecy, prophet | vision, dreams, foretold
Sacraments: sacrament | baptism, confirmation, anointing, eucharist, penance
Anointing of the sick: extreme unction, anointing of the sick, anoint the sick | oil, infirmity
Confirmation: sacrament of confirmation, chrism, laying on of hands | holy spirit, seal
Melchizedek: melchizedek | bread and wine, priesthood, abraham
Paschal lamb: paschal lamb, passover | lamb of god, unleavened, blood of the lamb
Providence: providence, divine providence | governance of god, care of god, chance
Heresy: heresy, heretic | luther, calvin, arians, schism
Vows: vow, religious life, monks | nazirite, oath, poverty, obedience
`.trim().split('\n').map(l => { const [, name, a, b] = /^([^:]+): ([^|]+)(?:\|(.*))?$/.exec(l), w = x => (x || '').split(',').map(y => y.trim()).filter(Boolean); return { name, core: w(a), more: w(b) }; });
if (typeof module !== 'undefined') module.exports = TOPICS;
