(() => {
  let active=false,cover='';
  window.stageVisual={
    available:true,source:'static-cover',
    setActive(value){active=!!value;},
    setCover(value){cover=String(value||'');},
    setDamping(){},setEnergy(){},setAudioFrame(){},reset(){},releaseDormant(){},
    debug(){return{source:'static-cover',active,gpu:false,cover,animated:false};}
  };
})();
